'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History, X } from 'lucide-react';

import { useAuth } from '@/lib/auth-context';
import { apiFetch, safeJson } from '@/lib/api';
import { toast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import Breadcrumbs from '@/components/ui/Breadcrumbs';
import HeroCarousel, { Banner } from '@/components/home/HeroCarousel';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import CartBundlingSuggestion from './CartBundlingSuggestion';
import CartList, { CartItem } from './CartList';
import CartSummary from './CartSummary';

type CartDatabaseItem = {
  id: string;
  qty: number;
  variant_id: string | null;
  produk_varian: {
    price: number;
    ukuran: string | null;
    img: string | null;
    stok?: number | null;
    produk: { nama_produk: string; deskripsi?: string | null } | null;
  } | null;
};

type PublicBannerItem = {
  id: string;
  image_url: string;
  title?: string | null;
  subtitle?: string | null;
  promo_code?: string | null;
  cta_text?: string | null;
  link_url?: string | null;
};

export default function CartClient() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const [loginDialogDismissed, setLoginDialogDismissed] = useState(false);
  const showLoginDialog = !authLoading && !userId && !loginDialogDismissed;

  const { data: cartItems = [], isLoading: isCartLoading, isError: isCartError, error: cartError, refetch: refetchCart } = useQuery<CartItem[]>({
    queryKey: ['cart', userId],
    queryFn: async () => {
      if (!userId) return [];
      const res = await apiFetch('/cart', { method: 'GET' });
      const result = await safeJson<{ data?: CartDatabaseItem[]; error?: string; message?: string }>(res);
      if (!res.ok) throw new Error(result.error || result.message || 'Gagal memuat keranjang.');
      return (result.data ?? []).map((item) => {
        const variant = item.produk_varian;
        return {
          id: item.id,
          variant_id: item.variant_id ?? '',
          name: variant?.produk?.nama_produk ?? 'Produk',
          ukuran: variant?.ukuran ?? 'Reguler',
          img: variant?.img || '/placeholder.png',
          price: Number(variant?.price ?? 0),
          qty: Number(item.qty ?? 1),
          stok: Number(variant?.stok ?? 99),
        };
      });
    },
    enabled: !!userId,
  });

  const { data: bannersData = [], isLoading: isBannerLoading } = useQuery<Banner[]>({
    queryKey: ['hero-banners'],
    queryFn: async () => {
      const res = await apiFetch('/public/banners', { method: 'GET' });
      if (!res.ok) {
        toast.add({ type: 'error', title: 'Gagal Memuat Banner', description: 'Banner promosi gagal dimuat.' });
        return [];
      }
      const result = await safeJson<{ data?: PublicBannerItem[] }>(res);
      return (result.data ?? []).map((item) => ({
        id: item.id,
        img: item.image_url,
        alt: item.title || 'Promo',
        link: item.link_url || '#',
        title: item.title || null,
        subtitle: item.subtitle || null,
        promoCode: item.promo_code || null,
        ctaText: item.cta_text || null,
      }));
    },
    staleTime: 300000,
  });

  const isCartBusy = authLoading || isCartLoading;

  const updateQtyMutation = useMutation({
    mutationKey: ['updateCartQty', userId],
    scope: { id: 'cart-qty' },
    mutationFn: async ({ id, nextQty }: { id: string; nextQty: number }) => {
      const res = await apiFetch(`/cart/items/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qty: nextQty }),
      });
      if (!res.ok) {
        const result = await safeJson<{ error?: string; message?: string }>(res);
        throw new Error(result.error || result.message || 'Gagal mengubah jumlah.');
      }
    },
    onMutate: async ({ id, nextQty }) => {
      await queryClient.cancelQueries({ queryKey: ['cart', userId] });
      const previousCart = queryClient.getQueryData<CartItem[]>(['cart', userId]);
      queryClient.setQueryData<CartItem[]>(['cart', userId], (old = []) =>
        old.map((item) => {
          if (item.id !== id) return item;
          if (nextQty < 1) return item;
          // Menurunkan qty selalu boleh (stok bisa saja sudah turun di bawah qty keranjang);
          // menaikkan tetap dibatasi stok.
          if (nextQty > item.stok && nextQty > item.qty) return item;
          return { ...item, qty: nextQty };
        })
      );
      return { previousCart };
    },
    onError: (error: Error, _variables, context) => {
      if (context?.previousCart) queryClient.setQueryData(['cart', userId], context.previousCart);
      const description =
        error.name === 'TimeoutError'
          ? 'Permintaan melebihi batas waktu. Periksa koneksi Anda dan coba lagi.'
          : error.message || 'Gagal mengubah jumlah produk.';
      toast.add({ type: 'error', title: 'Gagal Mengubah Jumlah', description });
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: ['updateCartQty', userId] }) <= 1) {
        queryClient.invalidateQueries({ queryKey: ['cart', userId] });
        queryClient.invalidateQueries({ queryKey: ['cartCount'] });
      }
    },
  });

  const handleUpdateQty = (id: string, delta: number) => {
    const latestCart = queryClient.getQueryData<CartItem[]>(['cart', userId]) ?? cartItems;
    const item = latestCart.find((c) => c.id === id);
    if (!item) return;
    const nextQty = item.qty + delta;
    if (nextQty < 1) return;
    // Turunkan selalu boleh walau stok sudah di bawah qty; naikkan dibatasi stok.
    if (delta > 0 && nextQty > item.stok) return;
    updateQtyMutation.mutate({ id, nextQty });
  };

  const removeItemMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiFetch(`/cart/items/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const result = await safeJson<{ error?: string; message?: string }>(res);
        throw new Error(result.error || result.message || 'Gagal menghapus produk');
      }
    },
    onSuccess: () => (queryClient.invalidateQueries({ queryKey: ['cart', userId] }), queryClient.invalidateQueries({ queryKey: ['cartCount'] }), toast.add({ type: 'success', title: 'Produk Dihapus' })),
    onError: () => toast.add({ type: 'error', title: 'Gagal Menghapus Produk' }),
  });

  const clearCartMutation = useMutation({
    mutationFn: async () => {
      const res = await apiFetch('/cart', { method: 'DELETE' });
      if (!res.ok) {
        const result = await safeJson<{ error?: string; message?: string }>(res);
        throw new Error(result.error || result.message || 'Gagal mengosongkan keranjang');
      }
    },
    onSuccess: () => (queryClient.invalidateQueries({ queryKey: ['cart', userId] }), queryClient.invalidateQueries({ queryKey: ['cartCount'] }), toast.add({ type: 'success', title: 'Keranjang Dikosongkan' })),
    onError: () => toast.add({ type: 'error', title: 'Gagal Mengosongkan Keranjang', description: 'Silakan coba lagi.' }),
  });

  const subtotal = cartItems.reduce((total, item) => total + item.price * item.qty, 0);
  const cartProductNames = Array.from(new Set(cartItems.map((item) => item.name)));
  const isCartMutating =
    updateQtyMutation.isPending || removeItemMutation.isPending || clearCartMutation.isPending;

  const checkoutMutation = useMutation({
    mutationFn: async ({ promoCode }: { discountAmount: number; promoCode: string | null }) => {
      if (!userId) throw new Error('User belum login.');

      const response = await apiFetch(
        '/orders/checkout',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ promoCode: promoCode || undefined }),
        },
        15000,
      );

      const result = await safeJson<{ order_id?: string; error?: string; message?: string }>(response);
      if (!response.ok || !result.order_id) throw new Error(result.error || result.message || 'Gagal membuat pesanan');
      return result.order_id;
    },
    onSuccess: (newOrderId) => {
      queryClient.invalidateQueries({ queryKey: ['cart', userId] });
      queryClient.invalidateQueries({ queryKey: ['cartCount'] });
      toast.add({ type: 'success', title: 'Pesanan Disiapkan', description: 'Mengarahkan ke pembayaran...' });
      router.push(`/checkout?order_id=${newOrderId}`);
    },
    onError: (error: Error) => {
      const description =
        error.name === 'TimeoutError'
          ? 'Permintaan melebihi batas waktu. Periksa koneksi internet Anda dan coba lagi.'
          : error.message;
      toast.add({ type: 'error', title: 'Gagal Memproses Checkout', description });
    },
  });

  return (
    <div
      className="animate-[fade-in-up_0.4s_ease-out_both] mx-auto w-full max-w-7xl px-4 py-6 md:py-12 sm:px-6 lg:px-8"
    >
      <Breadcrumbs items={[{ label: 'Keranjang' }]} />
      <div className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-3xl font-extrabold text-gray-900">Keranjang Belanja</h1>
          <p className="mt-1 text-gray-500">Anda memiliki <span className="font-semibold text-gray-700">{cartItems.length}</span> produk</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <Button variant="outline" onClick={() => router.push('/orders')} className="flex-1 sm:flex-none gap-2 rounded-2xl shadow-sm">
            <History className="h-4 w-4" /> Riwayat Belanja
          </Button>
          {cartItems.length > 0 && (
            <Button variant="outline" onClick={async () => {
              const confirmed = await confirm({
                title: 'Kosongkan Keranjang?',
                description: `Semua ${cartItems.length} produk di keranjang akan dihapus.`,
                confirmLabel: 'Ya, Kosongkan',
                variant: 'danger',
              });
              if (confirmed) clearCartMutation.mutate();
            }} disabled={clearCartMutation.isPending} className="flex-1 sm:flex-none gap-2 rounded-2xl text-gray-500 shadow-sm hover:border-red-500 hover:text-red-600">
              <X className="h-4 w-4" /> {clearCartMutation.isPending ? 'Menghapus...' : 'Kosongkan Keranjang'}
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col items-start gap-8 lg:flex-row">
        <div className="flex w-full flex-col gap-6 lg:w-2/3">
          <CartList
            items={cartItems}
            isLoading={isCartBusy}
            isError={isCartError}
            errorMessage={cartError instanceof Error ? cartError.message : undefined}
            onRetry={() => void refetchCart()}
            onUpdateQty={handleUpdateQty}
            onRemoveItem={async (id) => {
              const item = cartItems.find((c) => c.id === id);
              const confirmed = await confirm({
                title: 'Hapus Produk?',
                description: `${item?.name || 'Produk ini'} akan dihapus dari keranjang.`,
                confirmLabel: 'Ya, Hapus',
                variant: 'danger',
              });
              if (confirmed) removeItemMutation.mutate(id);
            }}
          />
          {!isCartBusy && cartItems.length > 0 && (
            <CartBundlingSuggestion cartProductNames={cartProductNames} userId={userId} />
          )}
          {!isBannerLoading && bannersData.length > 0 && <div className="w-full overflow-hidden rounded-2xl shadow-sm"><HeroCarousel banners={bannersData} compact /></div>}
        </div>
        <div className="w-full lg:w-1/3">
          <CartSummary
            subtotal={subtotal}
            cartCount={cartItems.length}
            isCartLoading={isCartBusy}
            isCartMutating={isCartMutating}
            onCheckout={(d, p) => {
              if (checkoutMutation.isPending || isCartMutating) return;
              checkoutMutation.mutate({ discountAmount: d, promoCode: p });
            }}
            isCheckoutLoading={checkoutMutation.isPending}
          />
        </div>
      </div>

      <Dialog open={showLoginDialog} onOpenChange={(open) => { if (!open) setLoginDialogDismissed(true); }}>
        <DialogContent className="sm:max-w-md w-[90vw] mx-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>Anda belum login</DialogTitle>
            <DialogDescription>Silakan login terlebih dahulu untuk melihat keranjang belanja Anda.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="sm:justify-start">
            <Button type="button" onClick={() => router.push('/login')} className="w-full">Menuju Halaman Login</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
