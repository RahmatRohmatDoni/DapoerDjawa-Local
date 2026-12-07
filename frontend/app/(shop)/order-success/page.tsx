import { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { AlertCircle, ArrowRight, CheckCircle, Clock, ShoppingBag, XCircle } from 'lucide-react';

import { Footer } from '@/components/layout/Footer';
import { SERVER_API_URL, safeJson } from '@/lib/api';
import { STORE_NAME } from '@/lib/store-defaults';

export const metadata: Metadata = {
  title: 'Status Pesanan',
  description: 'Informasi status pesanan Anda di DapoerDjawa.',
  robots: { index: false, follow: false },
  alternates: { canonical: '/order-success' },
};

export default async function OrderSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { order_id, status } = await searchParams;
  const orderId = typeof order_id === 'string' ? order_id : undefined;
  const statusParam = typeof status === 'string' ? status.toLowerCase() : undefined;

  let orderRecord: { invoice_number: string | null; status: string | null } | null = null;

  if (orderId) {
    try {
      const cookieStore = await cookies();
      const cookieHeader = cookieStore
        .getAll()
        .map((c) => `${c.name}=${c.value}`)
        .join('; ');

      const res = await fetch(`${SERVER_API_URL}/orders/${encodeURIComponent(orderId)}`, {
        headers: cookieHeader ? { cookie: cookieHeader } : {},
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const json = await safeJson<{ data?: { invoice_number?: string; status?: string } }>(res, {});
        if (json.data) {
          orderRecord = {
            invoice_number: json.data.invoice_number ?? null,
            status: json.data.status ?? null,
          };
        }
      }
    } catch {
      orderRecord = null;
    }
  }

  const orderStatus = orderRecord?.status?.toLowerCase();
  const isSuccess =
    orderStatus === 'paid' ||
    orderStatus === 'shipped' ||
    orderStatus === 'delivered';
  const isCancelledOrFailed =
    orderStatus === 'cancelled' ||
    orderStatus === 'refunded' ||
    orderStatus === 'returned' ||
    orderStatus === 'cancel_requested';
  const isPending =
    !isSuccess &&
    !isCancelledOrFailed &&
    (statusParam === 'pending' || orderStatus === 'pending' || orderStatus === 'draft');
  const invoiceNumber = orderRecord?.invoice_number || null;

  return (
    <section className="bg-gray-50 text-gray-800 min-h-screen flex flex-col">
      <main className="container mx-auto max-w-lg px-4 sm:px-6 pt-28 md:pt-36 pb-16 flex-1 flex items-start justify-center">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 md:p-12 w-full text-center">
          {!orderRecord ? (
            <>
              <div className="flex justify-center mb-6 animate-[badgePop_0.4s_ease-out_both]">
                <div className="w-20 h-20 rounded-full bg-gray-100 flex items-center justify-center">
                  <AlertCircle className="w-12 h-12 text-gray-500" strokeWidth={1.5} />
                </div>
              </div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight mb-2">
                Pesanan Tidak Ditemukan
              </h1>
              <p className="text-gray-600 text-sm md:text-base leading-relaxed mb-8 max-w-sm mx-auto">
                Kami tidak dapat menemukan data pesanan tersebut di akun Anda. Silakan periksa halaman Riwayat Pesanan.
              </p>
            </>
          ) : isCancelledOrFailed ? (
            <>
              <div className="flex justify-center mb-6 animate-[badgePop_0.4s_ease-out_both]">
                <div className="w-20 h-20 rounded-full bg-red-50 flex items-center justify-center">
                  <XCircle className="w-12 h-12 text-red-500" strokeWidth={1.5} />
                </div>
              </div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight mb-2">
                Pesanan Dibatalkan
              </h1>
              {invoiceNumber && (
                <p className="text-sm text-gray-600 font-medium mb-4">
                  No. Invoice: <span className="font-mono font-bold text-gray-800">{invoiceNumber}</span>
                </p>
              )}
              <p className="text-gray-600 text-sm md:text-base leading-relaxed mb-8 max-w-sm mx-auto">
                Status pesanan Anda saat ini adalah <strong>{orderStatus}</strong>. Stok produk telah dikembalikan secara otomatis.
              </p>
            </>
          ) : (
            <>
              <div className="flex justify-center mb-6 animate-[badgePop_0.4s_ease-out_both]">
                <div className={`w-20 h-20 rounded-full flex items-center justify-center ${isPending ? 'bg-amber-50' : 'bg-green-50'}`}>
                  {isPending ? (
                    <Clock className="w-12 h-12 text-amber-500" strokeWidth={1.5} />
                  ) : (
                    <CheckCircle className="w-12 h-12 text-green-500" strokeWidth={1.5} />
                  )}
                </div>
              </div>

              <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight mb-2">
                {isPending ? 'Menunggu Pembayaran' : 'Pesanan Berhasil!'}
              </h1>

              {invoiceNumber && (
                <p className="text-sm text-gray-600 font-medium mb-4">
                  No. Invoice: <span className="font-mono font-bold text-gray-800">{invoiceNumber}</span>
                </p>
              )}

              <p className="text-gray-600 text-sm md:text-base leading-relaxed mb-8 max-w-sm mx-auto">
                {isPending
                  ? `Pesanan Anda di ${STORE_NAME} telah tercatat. Silakan selesaikan pembayaran agar pesanan segera diproses.`
                  : `Terima kasih telah berbelanja di ${STORE_NAME}. Pesanan Anda telah dibayar dan sedang diproses.`}
              </p>
            </>
          )}

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/orders"
              className="inline-flex items-center justify-center gap-2 bg-black text-white font-bold py-3 px-6 rounded-xl hover:bg-gray-800 transition shadow-md text-sm"
            >
              <ShoppingBag className="w-4 h-4" />
              Lihat Pesanan
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 bg-white text-gray-800 font-bold py-3 px-6 rounded-xl border border-gray-200 hover:bg-gray-50 transition text-sm"
            >
              Lanjut Belanja
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </section>
  );
}
