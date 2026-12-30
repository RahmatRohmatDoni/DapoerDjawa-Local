'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { MapPin, Truck, CheckCircle, Loader2, AlertCircle, Search, Map } from 'lucide-react';

import { useAuth } from '@/lib/auth-context';
import { sanitizeInput } from '@/lib/sanitize';
import { apiFetch, safeJson } from '@/lib/api';
import { toast } from '@/components/ui/toast';
import { Footer } from '@/components/layout/Footer';
import FormField from './FormField';
import MockSnapModal from './MockSnapModal';
import Link from 'next/link';
import Image from 'next/image';
import Script from 'next/script';

const IS_MIDTRANS_MODE = process.env.NEXT_PUBLIC_PAYMENT_PROVIDER === 'midtrans';

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    snap: any;
  }
}

type DestinationResult = { id: string; name: string; label?: string };
type ShippingCourier = { id: string; name: string; price: number; estimasi: string; img: string };
type KomerceCostItem = {
  id?: string; code?: string; name?: string; description?: string;
  cost?: number; price?: number; etd?: string; estimation?: string;
};

z.config({ jitless: true });

const checkoutSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Nama minimal 3 karakter')
    .max(100, 'Nama maksimal 100 karakter')
    .regex(/^[a-zA-Z\s.'\-]+$/, 'Nama hanya boleh berisi huruf, spasi, titik, atau tanda hubung'),
  phone: z.string().trim().regex(/^(\+62|62|0)[0-9]{8,13}$/, 'Format nomor HP tidak valid (contoh: 08123456789)'),
  postalCode: z.string().trim().min(5, 'Kode pos wajib 5 angka').regex(/^[0-9]{5}$/, 'Harus 5 digit angka'),
  street: z
    .string()
    .trim()
    .min(10, 'Alamat terlalu singkat, lengkapi detail jalan/blok')
    .max(500, 'Alamat maksimal 500 karakter'),
  customerNote: z.string().max(500, 'Catatan maksimal 500 karakter').optional(),
  destinationId: z.string().min(1, 'Wajib memilih kecamatan tujuan'),
  destinationLabel: z.string().min(1, 'Wajib memilih kecamatan tujuan'),
  courierName: z.string().min(1, 'Wajib memilih jasa kurir'),
  courierPrice: z.number().min(0),
});
type CheckoutFormValues = z.infer<typeof checkoutSchema>;

type OrderDetail = {
  id: string;
  invoice_number?: string | null;
  status?: string | null;
  subtotal?: number;
  discount?: number;
  shipping_cost?: number;
  grand_total?: number;
  customer_name?: string | null;
  customer_phone?: string | null;
  shipping_address?: string | null;
  shipping_city?: string | null;
  shipping_postal_code?: string | null;
  shipping_area_id?: string | null;
  customer_note?: string | null;
  order_items?: Array<{
    id: string;
    qty: number;
    produk_varian?: {
      berat?: number | null;
      tinggi?: number | null;
      diameter?: number | null;
    } | null;
  }>;
};

type TokenizeResult = {
  token: string;
  provider?: string;
  order_id?: string;
  invoice_number?: string | null;
  gross_amount?: number;
};

export default function CheckoutClient() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('order_id');
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;

  const [keyword, setKeyword] = useState<string | null>(null);
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedCourierId, setSelectedCourierId] = useState<string | null>(null);
  const [isSnapOpen, setIsSnapOpen] = useState(false);
  const [mockPaymentSession, setMockPaymentSession] = useState<{
    orderId: string;
    invoiceNumber?: string | null;
    grossAmount: number;
  } | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);
  const [savedAddresses, setSavedAddresses] = useState<{ id: string; label: string; recipient_name: string; phone: string; street: string; postal_code: string; destination_id: string; destination_label: string; is_default: boolean }[]>([]);
  const [addressesLoaded, setAddressesLoaded] = useState(false);
  const hasHydratedFormRef = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedKeyword(keyword ?? ''), 600);
    return () => clearTimeout(timer);
  }, [keyword]);

  const { register, handleSubmit, formState: { errors, isValid }, setValue, control } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    mode: 'onChange',
    defaultValues: { name: '', phone: '', postalCode: '', street: '', customerNote: '', destinationId: '', destinationLabel: '', courierName: '', courierPrice: 0 },
  });

  const watchDestId = useWatch({ control, name: 'destinationId' });
  const watchDestLabel = useWatch({ control, name: 'destinationLabel' }) || '';
  const watchCourierPrice = useWatch({ control, name: 'courierPrice' }) || 0;
  const displayKeyword = keyword ?? watchDestLabel;

  // Load saved addresses (form hydration happens deterministically once both order & addresses load)
  useEffect(() => {
    if (authLoading) return;
    let active = true;
    const loadSavedAddresses = async () => {
      try {
        if (!userId) return;
        const res = await apiFetch('/addresses', { method: 'GET' });
        if (!res.ok) return;
        const result = await safeJson<{
          data?: Array<{
            id: string;
            label: string;
            recipient_name: string;
            phone: string;
            street: string;
            postal_code: string;
            destination_id: string;
            destination_label: string;
            is_default: boolean;
          }>;
        }>(res);
        if (active && result.data?.length) {
          setSavedAddresses(result.data);
        }
      } catch {
        // Network error: allow user to enter address manually
      } finally {
        if (active) setAddressesLoaded(true);
      }
    };
    void loadSavedAddresses();
    return () => { active = false; };
  }, [userId, authLoading]);

  const handleSelectSavedAddress = (addr: typeof savedAddresses[0]) => {
    setValue('name', addr.recipient_name, { shouldValidate: true });
    setValue('phone', addr.phone, { shouldValidate: true });
    setValue('postalCode', addr.postal_code, { shouldValidate: true });
    setValue('street', addr.street, { shouldValidate: true });
    if (addr.destination_id) {
      setValue('destinationId', addr.destination_id, { shouldValidate: true });
      setValue('destinationLabel', addr.destination_label, { shouldValidate: true });
      setKeyword(null);
    }
    setValue('courierName', '', { shouldValidate: true });
    setValue('courierPrice', 0, { shouldValidate: true });
    setSelectedCourierId(null);
  };

  const { data: orderData, isLoading: isOrderLoading, isError } = useQuery<OrderDetail>({
    queryKey: ['draftOrder', orderId],
    queryFn: async () => {
      const res = await apiFetch(`/orders/${orderId}`, { method: 'GET' });
      const result = await safeJson<{ data?: OrderDetail; error?: string; message?: string }>(res);
      if (!res.ok || !result.data) {
        throw new Error(result.error || result.message || 'Gagal memuat data pesanan');
      }
      return result.data;
    },
    enabled: !!orderId,
  });

  // Deterministic one-time form hydration: existing non-draft order values take priority over saved default address
  useEffect(() => {
    if (hasHydratedFormRef.current || isOrderLoading || !addressesLoaded) return;
    if (orderId && !orderData && !isError) return;

    const hasExistingOrderDetails =
      !!orderData &&
      orderData.status !== 'draft' &&
      Boolean(orderData.customer_name || orderData.shipping_address || orderData.shipping_area_id);

    if (hasExistingOrderDetails) {
      if (orderData.customer_name) setValue('name', orderData.customer_name, { shouldValidate: true });
      if (orderData.customer_phone) setValue('phone', orderData.customer_phone, { shouldValidate: true });
      if (orderData.shipping_postal_code) setValue('postalCode', orderData.shipping_postal_code, { shouldValidate: true });
      if (orderData.shipping_address) setValue('street', orderData.shipping_address, { shouldValidate: true });
      if (orderData.customer_note) setValue('customerNote', orderData.customer_note);
      if (orderData.shipping_area_id) {
        setValue('destinationId', orderData.shipping_area_id, { shouldValidate: true });
        if (orderData.shipping_city) {
          setValue('destinationLabel', orderData.shipping_city, { shouldValidate: true });
        }
      }
      hasHydratedFormRef.current = true;
      return;
    }

    if (savedAddresses.length > 0) {
      const defaultAddr = savedAddresses.find((a) => a.is_default) || savedAddresses[0];
      if (defaultAddr) {
        setValue('name', defaultAddr.recipient_name, { shouldValidate: true });
        setValue('phone', defaultAddr.phone, { shouldValidate: true });
        setValue('postalCode', defaultAddr.postal_code, { shouldValidate: true });
        setValue('street', defaultAddr.street, { shouldValidate: true });
        if (defaultAddr.destination_id) {
          setValue('destinationId', defaultAddr.destination_id, { shouldValidate: true });
          setValue('destinationLabel', defaultAddr.destination_label, { shouldValidate: true });
        }
      }
    }
    hasHydratedFormRef.current = true;
  }, [orderId, orderData, isOrderLoading, isError, addressesLoaded, savedAddresses, setValue]);

  // --- Kalkulasi dimensi & berat paket realistis (sinkron dengan OrdersService.finalizeOrder) ---
  const TOPLES_DIAMETER = 9;
  const GAP = 1;
  const PADDING = 4;
  const BASE_KARDUS_GR = 100;
  const BUBBLE_PER_TOPLES_GR = 30;
  const MAX_LAYERS = 2;
  const STACK_THRESHOLD = 4;

  let baseWeight = 0;
  let maxTinggi = 0;
  let maxDiameter = 0;
  let totalToples = 0;

  orderData?.order_items?.forEach((item) => {
    const variant = item.produk_varian;
    const berat = Number(variant?.berat) || 340;
    const tinggi = Number(variant?.tinggi) || 7;
    const rawDiameter = Number(variant?.diameter);
    const diameter = Number.isFinite(rawDiameter) && rawDiameter > 0 ? rawDiameter : TOPLES_DIAMETER;
    const qty = Math.max(1, Number(item.qty) || 1);
    baseWeight += berat * qty;
    maxTinggi = Math.max(maxTinggi, tinggi);
    maxDiameter = Math.max(maxDiameter, diameter);
    totalToples += qty;
  });

  if (!totalToples) {
    totalToples = 1;
    baseWeight = 340;
    maxTinggi = 7;
    maxDiameter = TOPLES_DIAMETER;
  }

  const layers = totalToples <= STACK_THRESHOLD ? 1 : Math.min(MAX_LAYERS, 2);
  const toplesPerLayer = Math.ceil(totalToples / layers);
  const cols = Math.ceil(Math.sqrt(toplesPerLayer));
  const rows = Math.ceil(toplesPerLayer / cols);
  const effectiveDiameter = maxDiameter > 0 ? maxDiameter : TOPLES_DIAMETER;
  const cellSize = effectiveDiameter + GAP;

  const totalLength = Math.ceil((cols * cellSize) + PADDING);
  const totalWidth = Math.ceil((rows * cellSize) + PADDING);
  const totalHeight = Math.ceil((maxTinggi * layers) + PADDING);
  const packagingWeight = BASE_KARDUS_GR + (BUBBLE_PER_TOPLES_GR * totalToples);
  const totalWeight = Math.ceil(baseWeight + packagingWeight);

  const { data: searchResults, isFetching: isSearchingDest, isError: isSearchDestError } = useQuery({
    queryKey: ['searchDest', debouncedKeyword],
    queryFn: async ({ signal }) => {
      const res = await apiFetch(
        `/shipping/areas?search=${encodeURIComponent(debouncedKeyword)}`,
        { signal },
        15000,
      );
      const result = await safeJson<{ data?: DestinationResult[]; error?: string; message?: string }>(res);
      if (!res.ok) throw new Error(result.error || result.message || 'Gagal mencari wilayah tujuan.');
      return result.data || [];
    },
    enabled: debouncedKeyword.length >= 3,
  });

  const { data: dynamicCouriers, isFetching: isLoadingOngkir, isError: isOngkirError } = useQuery({
    queryKey: ['ongkir', watchDestId, totalWeight, totalLength, totalWidth, totalHeight],
    queryFn: async ({ signal }) => {
      const res = await apiFetch(
        '/shipping/rates',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            destination: watchDestId,
            weight: totalWeight,
            length: totalLength,
            width: totalWidth,
            height: totalHeight,
            itemValue: orderData ? Math.max(0, (orderData.subtotal || 0) - (orderData.discount || 0)) : 50000,
          }),
          signal,
        },
        15000,
      );
      const result = await safeJson<{ data?: KomerceCostItem[]; error?: string; message?: string }>(res);
      if (!res.ok) throw new Error(result.error || result.message || 'Gagal memuat tarif kurir.');
      const courierLogos: Record<string, string> = {
        jne: '/icons/couriers/jne.png',
        sicepat: '/icons/couriers/sicepat.png',
        jnt: '/icons/couriers/jnt.svg',
        ide: '/icons/couriers/ide.png',
        sap: '/icons/couriers/sap.png',
        ninja: '/icons/couriers/ninja.png',
        pos: '/icons/couriers/pos.svg',
        anteraja: '/icons/couriers/anteraja.png',
        wahana: '/icons/couriers/wahana.png',
        tiki: '/icons/couriers/tiki.png',
      };
      return (result.data || []).map((item: KomerceCostItem) => {
        const rawEtd = item.estimation || item.etd || '';
        const cleanedEtd = rawEtd.replace(/\s*(hari|days?)\s*/gi, '').trim();
        const formattedEtd = cleanedEtd === '0' || cleanedEtd === ''
          ? 'Same Day' : `Estimasi ${cleanedEtd} hari`;
        const courierCode = (item.code || 'jne').toLowerCase();
        return {
          id: item.id || item.code || Math.random().toString(),
          name: item.name || item.description || item.code || 'Layanan Kurir',
          price: item.price || item.cost || 0,
          estimasi: formattedEtd || 'Reguler',
          img: courierLogos[courierCode] || '/icons/courier-default.svg',
        } as ShippingCourier;
      });
    },
    enabled: !!watchDestId && !!orderData,
  });

  const handleSelectDestination = (dest: DestinationResult) => {
    const label = dest.label || dest.name;
    setValue('destinationId', dest.id, { shouldValidate: true });
    setValue('destinationLabel', label, { shouldValidate: true });
    setValue('courierName', '', { shouldValidate: true });
    setValue('courierPrice', 0, { shouldValidate: true });
    setSelectedCourierId(null);
    setKeyword(null);
    setShowDropdown(false);
  };

  const paymentMutation = useMutation({
    mutationFn: async (formData: CheckoutFormValues): Promise<TokenizeResult> => {
      if (IS_MIDTRANS_MODE && (typeof window === 'undefined' || !window.snap)) {
        throw new Error('Sistem pembayaran Midtrans belum siap. Silakan tunggu beberapa detik lalu coba lagi.');
      }

      const finalizeRes = await apiFetch(
        `/orders/${orderId}/finalize`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: sanitizeInput(formData.name),
            customerPhone: formData.phone,
            shippingAddress: sanitizeInput(formData.street),
            shippingCity: sanitizeInput(formData.destinationLabel),
            shippingPostalCode: formData.postalCode,
            shippingCourier: formData.courierName,
            shippingCost: formData.courierPrice,
            shippingAreaId: formData.destinationId,
            customerNote: formData.customerNote ? sanitizeInput(formData.customerNote) : undefined,
          }),
        },
        15000,
      );
      if (!finalizeRes.ok) {
        const finalizeErr = await safeJson<{ error?: string; message?: string }>(finalizeRes);
        throw new Error(finalizeErr.error || finalizeErr.message || 'Gagal memproses pesanan di server.');
      }

      // Pesanan gratis (total 0, mis. promo 100%): backend langsung menandai paid,
      // tidak perlu token Midtrans.
      const finalizeJson = await safeJson<{ status?: string }>(finalizeRes);
      if (finalizeJson?.status === 'paid') {
        return {
          token: 'free-order',
          provider: 'free',
          order_id: orderData?.id || orderId || '',
          invoice_number: orderData?.invoice_number,
          gross_amount: 0,
        };
      }

      const response = await apiFetch(
        '/payment/tokenize',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order_id: orderData?.id }),
        },
        15000,
      );
      const result = await safeJson<Partial<TokenizeResult> & { error?: string; message?: string }>(response);
      if (!response.ok || !result.token) throw new Error(result.error || result.message || 'Gagal mendapatkan token pembayaran');
      return {
        token: result.token,
        provider: result.provider,
        order_id: result.order_id || orderData?.id || orderId || '',
        invoice_number: result.invoice_number ?? orderData?.invoice_number,
        gross_amount:
          result.gross_amount ??
          Math.max(0, (orderData?.subtotal || 0) - (orderData?.discount || 0) + formData.courierPrice),
      };
    },
    onSuccess: async (tokenResult: TokenizeResult) => {
      if (tokenResult.provider === 'free') {
        toast.add({ type: 'success', title: 'Pesanan Berhasil!' });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['orderHistory'] }),
          queryClient.invalidateQueries({ queryKey: ['draftOrder', orderId] }),
        ]);
        router.push(`/order-success?order_id=${orderId}`);
        return;
      }
      if (!IS_MIDTRANS_MODE || tokenResult.provider === 'mock') {
        setIsSnapOpen(true);
        setMockPaymentSession({
          orderId: tokenResult.order_id || orderId || '',
          invoiceNumber: tokenResult.invoice_number,
          grossAmount: tokenResult.gross_amount || 0,
        });
        return;
      }

      if (window.snap) {
        setIsSnapOpen(true);
        try {
        window.snap.pay(tokenResult.token, {
          onSuccess: async () => {
            setIsSnapOpen(false);
            toast.add({ type: 'success', title: 'Pembayaran Berhasil!' });
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: ['orderHistory'] }),
              queryClient.invalidateQueries({ queryKey: ['draftOrder', orderId] }),
            ]);
            router.push(`/order-success?order_id=${orderId}`);
          },
          onPending: async () => {
            setIsSnapOpen(false);
            toast.add({ type: 'success', title: 'Menunggu Pembayaran' });
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: ['orderHistory'] }),
              queryClient.invalidateQueries({ queryKey: ['draftOrder', orderId] }),
            ]);
            router.push(`/order-success?order_id=${orderId}&status=pending`);
          },
          onError: () => {
            setIsSnapOpen(false);
            toast.add({ type: 'error', title: 'Pembayaran Gagal', description: 'Silakan coba lagi atau lanjutkan dari Riwayat Pesanan.' });
          },
          onClose: () => {
            setIsSnapOpen(false);
            void queryClient.invalidateQueries({ queryKey: ['orderHistory'] });
            void queryClient.invalidateQueries({ queryKey: ['draftOrder', orderId] });
            toast.add({
              type: 'info',
              title: 'Pembayaran Belum Selesai',
              description: 'Pesanan Anda tersimpan. Anda dapat melanjutkan pembayaran dari halaman Riwayat Pesanan.',
            });
          },
        });
        } catch (err) {
          // snap.pay bisa gagal sinkron (iframe diblokir, token invalid): jangan biarkan
          // isSnapOpen nyangkut true sehingga tombol terkunci di "Memproses...".
          setIsSnapOpen(false);
          toast.add({
            type: 'error',
            title: 'Gagal Membuka Jendela Pembayaran',
            description:
              err instanceof Error ? err.message : 'Silakan coba lagi atau lanjutkan dari Riwayat Pesanan.',
          });
        }
      } else {
        toast.add({ type: 'error', title: 'Midtrans belum dimuat.' });
      }
    },
    onError: (error: Error) => {
      const description =
        error.name === 'TimeoutError'
          ? 'Permintaan melebihi batas waktu. Periksa server lokal Anda dan coba lagi.'
          : error.message;
      toast.add({ type: 'error', title: 'Gagal Memproses', description });
    },
  });

  if (!orderId) {
    return (
      <div className="container mx-auto py-24 md:py-32 px-4 text-center text-red-500 font-medium flex flex-col items-center">
        <AlertCircle className="w-12 h-12 mb-4 text-red-400" />
        <p>Akses ditolak: ID Pesanan tidak ditemukan.</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="container mx-auto py-24 md:py-32 px-4 text-center flex flex-col items-center max-w-md">
        <AlertCircle className="w-12 h-12 mb-4 text-red-400" />
        <h2 className="text-xl font-bold text-gray-900 mb-2">Gagal Memuat Pesanan</h2>
        <p className="text-sm text-gray-600 mb-6">
          Data pesanan tidak dapat dimuat. Periksa koneksi Anda lalu muat ulang halaman, atau kembali ke Riwayat Pesanan.
        </p>
        <Link href="/orders" className="bg-black text-white px-6 py-3 rounded-xl text-sm font-bold hover:bg-gray-800 transition">
          Lihat Riwayat Pesanan
        </Link>
      </div>
    );
  }

  if (orderData && !['draft', 'pending'].includes((orderData.status || '').toLowerCase())) {
    return (
      <div className="container mx-auto py-24 md:py-32 px-4 text-center flex flex-col items-center max-w-md">
        <CheckCircle className="w-12 h-12 mb-4 text-emerald-500" />
        <h2 className="text-xl font-bold text-gray-900 mb-2">Pesanan Sudah Diproses</h2>
        <p className="text-sm text-gray-600 mb-6">Pesanan ini berstatus &quot;{orderData.status}&quot; dan tidak memerlukan pembayaran lagi.</p>
        <Link href="/orders" className="bg-black text-white px-6 py-3 rounded-xl text-sm font-bold hover:bg-gray-800 transition">
          Lihat Riwayat Pesanan
        </Link>
      </div>
    );
  }

  return (
    <>
    <main className="container mx-auto max-w-7xl px-4 md:px-6 pt-24 lg:pt-32 pb-12 lg:pb-16 flex-1 w-full relative z-0 animate-none">
      {IS_MIDTRANS_MODE && (
        <Script src={`https://app.${process.env.NEXT_PUBLIC_MIDTRANS_ENV === 'production' ? '' : 'sandbox.'}midtrans.com/snap/snap.js`} data-client-key={process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY} strategy="afterInteractive" />
      )}

      <div className="mb-6 lg:mb-10 text-center md:text-left">
        <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight">Pembayaran</h1>
        <p className="text-gray-600 mt-1 text-sm md:text-base font-medium">Lengkapi alamat pengiriman dan selesaikan pembayaranmu.</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 md:gap-10">
        <div className="w-full lg:w-[65%] space-y-6 md:space-y-8">
          <form
            id="checkout-form"
            onSubmit={handleSubmit((data) => {
              if (paymentMutation.isPending || isSnapOpen) return;
              paymentMutation.mutate(data);
            })}
            className="bg-white p-5 md:p-8 rounded-2xl shadow-sm border border-gray-100 overflow-visible"
          >
            {savedAddresses.length > 0 && (
              <div className="mb-6 pb-6 border-b border-gray-100">
                <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">Pilih Alamat Tersimpan</p>
                <div className="flex flex-wrap gap-2">
                  {savedAddresses.map((addr) => (
                    <button key={addr.id} type="button" onClick={() => handleSelectSavedAddress(addr)} className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-700 transition hover:border-black hover:bg-gray-100">
                      <MapPin className="h-3.5 w-3.5 text-gray-400" />
                      {addr.label} - {addr.recipient_name}
                      {addr.is_default && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">Utama</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex items-center gap-3 mb-6 md:mb-8 pb-4 border-b border-gray-100">
              <MapPin className="w-6 h-6 md:w-7 md:h-7 text-black" />
              <h2 className="text-lg md:text-xl font-semibold">Alamat Lengkap Penerima</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5 md:gap-y-6">
              <FormField label="Nama Lengkap" name="name" register={register} errors={errors} placeholder="Budi Santoso" />
              <FormField label="Nomor HP (WhatsApp)" name="phone" type="tel" register={register} errors={errors} placeholder="08123456789" />
              <FormField label="Kode Pos" name="postalCode" register={register} errors={errors} maxLength={5} placeholder="Contoh: 76114" />
              <div className="md:col-span-2">
                <FormField label="Alamat Jalan, No Rumah, RT/RW" name="street" register={register} errors={errors} isTextArea placeholder="Jl. Merdeka No. 123, Blok C..." />
              </div>
              <div className="md:col-span-2 relative" ref={dropdownRef}>
                <label className="block text-sm font-semibold mb-1.5">Kecamatan / Kota Tujuan</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Search className="h-5 w-5 text-gray-400" />
                  </div>
                  <input
                    type="text"
                    placeholder="Ketik minimal 3 huruf (misal: Cicendo)..."
                    value={displayKeyword}
                    onChange={(e) => {
                      setKeyword(e.target.value);
                      setShowDropdown(true);
                      if (watchDestId || selectedCourierId) {
                        setValue('destinationId', '', { shouldValidate: true });
                        setValue('destinationLabel', '', { shouldValidate: true });
                        setValue('courierName', '', { shouldValidate: true });
                        setValue('courierPrice', 0, { shouldValidate: true });
                        setSelectedCourierId(null);
                      }
                    }}
                    onFocus={() => setShowDropdown(true)}
                    onKeyDown={(e) => { if (e.key === 'Escape') setShowDropdown(false); }}
                    className={`w-full pl-10 pr-10 py-2.5 border rounded-lg focus:ring-1 focus:ring-black transition-colors ${
                      watchDestId ? 'border-green-500 bg-green-50/50 text-green-900 font-medium' : errors.destinationId ? 'border-red-500' : 'border-gray-300'
                    }`}
                  />
                  {isSearchingDest && <div className="absolute inset-y-0 right-0 pr-3 flex items-center"><Loader2 className="w-5 h-5 animate-spin text-gray-400" /></div>}
                  {watchDestId && !isSearchingDest && <div className="absolute inset-y-0 right-0 pr-3 flex items-center"><CheckCircle className="w-5 h-5 text-green-500" /></div>}
                </div>
                {errors.destinationId && <p className="text-red-500 text-xs mt-1.5 font-medium">{errors.destinationId.message}</p>}
                {showDropdown && (keyword?.length ?? 0) >= 3 && (
                  <ul className="absolute z-50 w-full mt-2 bg-white border border-gray-200 rounded-xl shadow-xl max-h-48 overflow-y-auto">
                    {isSearchingDest || (keyword ?? '') !== debouncedKeyword ? (
                      <li className="px-4 py-8 text-center text-sm text-gray-500 flex flex-col items-center gap-2"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /> Mencari wilayah...</li>
                    ) : isSearchDestError ? (
                      <li className="px-4 py-4 text-center text-sm text-red-500">Gagal memuat wilayah. Silakan coba lagi.</li>
                    ) : searchResults?.length ? (
                      searchResults.map((res) => (
                        <li key={res.id} onClick={() => handleSelectDestination(res)} className="px-4 py-3 hover:bg-gray-50 cursor-pointer border-b border-gray-100 text-sm flex items-center gap-3">
                          <Map className="w-4 h-4 text-gray-400 shrink-0" /> <span className="font-medium text-gray-800">{res.name || res.label}</span>
                        </li>
                      ))
                    ) : (
                      <li className="px-4 py-4 text-center text-sm text-gray-500">Kecamatan tidak ditemukan. Coba ejaan lain.</li>
                    )}
                  </ul>
                )}
              </div>
              <div className="md:col-span-2">
                <FormField label={<span>Catatan Pesanan <span className="text-gray-400 font-normal">(Opsional)</span></span>} name="customerNote" register={register} errors={errors} isTextArea placeholder="Contoh: Tolong packing extra..." />
              </div>
            </div>
          </form>

          <div className="bg-white p-5 md:p-8 rounded-2xl shadow-sm border border-gray-100">
            <div className="flex items-center gap-3 mb-5 md:mb-6 pb-4 border-b border-gray-100">
              <Truck className="w-6 h-6 md:w-7 md:h-7 text-black" />
              <h2 className="text-lg md:text-xl font-semibold">Pilih Jasa Kurir</h2>
            </div>
            {!watchDestId ? (
              <div className="bg-gray-50 border border-gray-200 border-dashed rounded-xl p-6 md:p-8 text-center text-gray-600 text-sm font-medium">Silakan cari dan pilih kecamatan tujuan terlebih dahulu.</div>
            ) : isLoadingOngkir ? (
              <div className="flex flex-col items-center justify-center gap-3 py-8 md:py-10 bg-gray-50/50 rounded-xl border border-gray-100"><Loader2 className="w-8 h-8 animate-spin text-gray-400" /> <span className="text-sm text-gray-600 font-medium">Menghitung ongkos...</span></div>
            ) : dynamicCouriers?.length ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 md:gap-4 max-h-96 overflow-y-auto pr-1 pb-1">
                {dynamicCouriers.map((courier: ShippingCourier) => (
                  <button
                    key={courier.id} type="button" onClick={() => { setSelectedCourierId(courier.id); setValue('courierName', courier.name, { shouldValidate: true }); setValue('courierPrice', courier.price, { shouldValidate: true }); }}
                    className={`flex flex-col p-4 border-2 rounded-2xl w-full text-left transition duration-200 ${selectedCourierId === courier.id ? 'border-black bg-gray-50/50 ring-1 ring-black shadow-sm' : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50/30'}`}
                  >
                    <div className="flex justify-between items-center mb-3 w-full">
                      <div className="relative w-16 h-10 bg-white border border-gray-200 rounded shrink-0 flex justify-center items-center overflow-hidden">
                        <Image src={courier.img} alt={courier.name} width={64} height={40} className="w-full h-full object-contain p-1.5" onError={(e) => { (e.target as HTMLImageElement).src = '/icons/courier-default.svg'; }} />
                      </div>
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${selectedCourierId === courier.id ? 'border-black' : 'border-gray-300'}`}>
                        {selectedCourierId === courier.id && <div className="w-2.5 h-2.5 bg-black rounded-full" />}
                      </div>
                    </div>
                    <p className="font-bold text-gray-900 pr-2 leading-tight">{courier.name}</p>
                    <p className="text-sm text-gray-600 mb-3 flex-1 mt-1">{courier.estimasi}</p>
                    <p className="text-lg font-extrabold text-gray-900 mt-auto">Rp{courier.price.toLocaleString('id-ID')}</p>
                  </button>
                ))}
              </div>
            ) : isOngkirError ? (
              <div className="p-4 bg-red-50 text-red-600 rounded-xl text-sm font-medium border border-red-100 text-center">Gagal memuat tarif kurir. Periksa koneksi Anda dan coba pilih kembali tujuan.</div>
            ) : (
              <div className="p-4 bg-red-50 text-red-600 rounded-xl text-sm font-medium border border-red-100 text-center">Maaf, tidak ada layanan kurir yang tersedia.</div>
            )}
            {errors.courierName && <p className="text-red-500 text-xs mt-3 font-medium text-center">{errors.courierName.message}</p>}
          </div>
        </div>

        <div className="w-full lg:w-[35%]">
          <div className="bg-white border border-gray-100 rounded-2xl p-5 md:p-7 lg:sticky lg:top-28 shadow-sm">
            <h2 className="uppercase tracking-wide font-bold text-gray-900 text-base md:text-lg mb-5 md:mb-6 pb-2 border-b border-gray-100">Ringkasan Pesanan</h2>
            {isOrderLoading ? (
              <div className="flex items-center justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
            ) : isError ? (
              <p className="text-red-500 text-sm text-center">Gagal memuat data pesanan.</p>
            ) : (
              <div className="space-y-4 mb-6">
                <div className="flex justify-between text-sm md:text-base text-gray-600">
                  <span>Total Produk ({orderData?.order_items?.length || 0} item)</span>
                  <span className="font-semibold text-gray-900">Rp{(orderData?.subtotal || 0).toLocaleString('id-ID')}</span>
                </div>
                {(orderData?.discount || 0) > 0 && (
                  <div className="flex justify-between text-sm md:text-base text-green-600 font-medium">
                    <span>Voucher Diskon</span><span>- Rp{(orderData?.discount || 0).toLocaleString('id-ID')}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm md:text-base text-gray-600">
                  <span>Biaya Pengiriman</span>
                  <span className={`font-semibold ${watchCourierPrice > 0 ? 'text-gray-900' : 'text-gray-400 font-normal italic'}`}>
                    {watchCourierPrice > 0 ? `Rp${watchCourierPrice.toLocaleString('id-ID')}` : 'Belum dihitung'}
                  </span>
                </div>
                <div className="flex justify-between items-center text-gray-900 border-t border-gray-200 pt-5 mt-4">
                  <span className="text-base md:text-lg font-bold">Total Bayar</span>
                  <span className="text-xl md:text-2xl font-bold text-gray-900">
                    Rp{Math.max(0, (orderData?.subtotal || 0) - (orderData?.discount || 0) + watchCourierPrice).toLocaleString('id-ID')}
                  </span>
                </div>
              </div>
            )}
            <p className="text-xs text-gray-600 text-center mb-4 leading-relaxed px-1 md:px-2">
              Dengan melakukan pembayaran, Anda menyetujui <Link href="/terms-conditions" className="text-gray-800 font-semibold hover:underline">Syarat &amp; Ketentuan</Link>.
            </p>
            <button type="submit" form="checkout-form" disabled={!isValid || !selectedCourierId || paymentMutation.isPending || isSnapOpen} className="w-full flex items-center justify-center gap-2.5 bg-black text-white font-bold py-3.5 rounded-xl hover:bg-gray-800 transition shadow-md disabled:bg-gray-300 disabled:cursor-not-allowed">
              {paymentMutation.isPending || isSnapOpen ? <><Loader2 className="w-5 h-5 animate-spin" /> Memproses...</> : <><CheckCircle className="w-5 h-5" /> Bayar Sekarang</>}
            </button>
          </div>
        </div>
      </div>
    </main>
    {mockPaymentSession && (
      <MockSnapModal
        open={!!mockPaymentSession}
        orderId={mockPaymentSession.orderId}
        invoiceNumber={mockPaymentSession.invoiceNumber}
        grossAmount={mockPaymentSession.grossAmount}
        onSuccess={async () => {
          setMockPaymentSession(null);
          setIsSnapOpen(false);
          toast.add({ type: 'success', title: 'Pembayaran Berhasil (Simulasi Lokal)!' });
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['orderHistory'] }),
            queryClient.invalidateQueries({ queryKey: ['draftOrder', orderId] }),
          ]);
          router.push(`/order-success?order_id=${orderId}`);
        }}
        onPending={async () => {
          setMockPaymentSession(null);
          setIsSnapOpen(false);
          toast.add({ type: 'success', title: 'Menunggu Pembayaran' });
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['orderHistory'] }),
            queryClient.invalidateQueries({ queryKey: ['draftOrder', orderId] }),
          ]);
          router.push(`/order-success?order_id=${orderId}&status=pending`);
        }}
        onExpired={async () => {
          setMockPaymentSession(null);
          setIsSnapOpen(false);
          toast.add({ type: 'info', title: 'Pesanan Dibatalkan / Kedaluwarsa' });
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['orderHistory'] }),
            queryClient.invalidateQueries({ queryKey: ['draftOrder', orderId] }),
          ]);
          router.push('/orders');
        }}
        onClose={() => {
          setMockPaymentSession(null);
          setIsSnapOpen(false);
          void queryClient.invalidateQueries({ queryKey: ['orderHistory'] });
          void queryClient.invalidateQueries({ queryKey: ['draftOrder', orderId] });
          toast.add({
            type: 'info',
            title: 'Pembayaran Belum Selesai',
            description: 'Pesanan Anda tersimpan. Anda dapat melanjutkan pembayaran dari halaman Riwayat Pesanan.',
          });
        }}
      />
    )}
    <Footer />
  </>
  );
}
