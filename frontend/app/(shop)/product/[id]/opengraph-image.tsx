import { ImageResponse } from 'next/og';
import { SERVER_API_URL } from '@/lib/api';

export const alt = 'Produk DapoerDjawa';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let name = 'Produk';
  let priceLabel = '';

  try {
    const res = await fetch(`${SERVER_API_URL}/public/products/${encodeURIComponent(id)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });

    if (res.ok) {
      const data = (await res.json().catch(() => null)) as {
        product?: { nama_produk?: string };
        variants?: Array<{ price?: number }>;
      } | null;

      if (data?.product?.nama_produk) {
        name = data.product.nama_produk;
      }
      const prices = (data?.variants ?? [])
        .map((v) => Number(v.price))
        .filter((p) => Number.isFinite(p) && p > 0);
      if (prices.length > 0) {
        priceLabel = 'Mulai Rp' + Math.min(...prices).toLocaleString('id-ID');
      }
    }
  } catch {
    // Render fallback defaults when backend is offline during build
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          background: '#fffbeb',
          padding: 64,
          gap: 24,
        }}
      >
        <div style={{ fontSize: 28, color: '#d97706', fontWeight: 600 }}>DapoerDjawa</div>
        <div style={{ fontSize: 64, fontWeight: 800, color: '#111111' }}>{name}</div>
        {priceLabel !== '' && <div style={{ fontSize: 36, color: '#374151' }}>{priceLabel}</div>}
        <div style={{ fontSize: 22, color: '#6b7280' }}>Kue kering premium - Balikpapan</div>
      </div>
    ),
    size,
  );
}
