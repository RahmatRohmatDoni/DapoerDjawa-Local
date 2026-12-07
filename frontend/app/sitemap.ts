import type { MetadataRoute } from 'next';
import { SERVER_API_URL, safeJson } from '@/lib/api';
import { STORE_DOMAIN } from '@/lib/store-defaults';

export const dynamic = 'force-dynamic';

const STATIC_PAGES: Array<{ path: string; lastModified: string }> = [
  { path: '/', lastModified: '2026-11-01' },
  { path: '/faq', lastModified: '2026-11-01' },
  { path: '/contact', lastModified: '2026-11-01' },
  { path: '/kue-kering', lastModified: '2026-11-01' },
  { path: '/hampers', lastModified: '2026-11-01' },
  { path: '/hampers-lebaran', lastModified: '2026-11-01' },
  { path: '/hampers-natal', lastModified: '2026-11-01' },
  { path: '/hampers-imlek', lastModified: '2026-11-01' },
  { path: '/delivery-balikpapan', lastModified: '2026-11-01' },
  { path: '/tentang', lastModified: '2026-11-01' },
  { path: '/panduan/cara-menyimpan-kue-kering', lastModified: '2026-11-01' },
  { path: '/panduan/kue-kering-tahan-berapa-lama', lastModified: '2026-11-01' },
  { path: '/panduan/kue-kering-untuk-hajatan', lastModified: '2026-11-01' },
  { path: '/panduan/kue-kering-khas-kalimantan-timur', lastModified: '2026-12-03' },
  { path: '/terms-conditions', lastModified: '2026-10-01' },
  { path: '/return-policy', lastModified: '2026-10-01' },
  { path: '/privacy-policy', lastModified: '2026-10-01' },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = STORE_DOMAIN;

  let produk: Array<{
    id: string;
    slug?: string | null;
    created_at: string;
    produk_varian?: Array<{ img: string | null }> | null;
  }> = [];

  try {
    const res = await fetch(`${SERVER_API_URL}/public/products`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const payload = await safeJson<{ data?: typeof produk }>(res, {});
      produk = payload.data ?? [];
    }
  } catch {
    produk = [];
  }

  const productEntries: MetadataRoute.Sitemap = produk.map((p) => ({
    url: `${base}/product/${p.slug || p.id}`,
    lastModified: new Date(p.created_at),
    images: [
      ...new Set(
        (p.produk_varian ?? [])
          .map((v) => v.img)
          .filter((url): url is string => Boolean(url))
          .map((url) => (url.startsWith('/') ? `${base}${url}` : url)),
      ),
    ],
  }));

  const staticEntries: MetadataRoute.Sitemap = STATIC_PAGES.map((p) => ({
    url: `${base}${p.path}`,
    lastModified: new Date(p.lastModified),
  }));

  return [...staticEntries, ...productEntries];
}
