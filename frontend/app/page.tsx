import { Suspense } from 'react';
import { Metadata } from 'next';

import MainPageClient from '@/components/home/MainPageClient';
import HomepageSkeleton from '@/components/home/HomepageSkeleton';
import { SERVER_API_URL, safeJson } from '@/lib/api';
import { STORE_DOMAIN, STORE_NAME, STORE_TAGLINE } from '@/lib/store-defaults';
import type { Banner } from '@/components/home/HeroCarousel';
import type { Product } from '@/components/home/ProductGrid';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: `${STORE_NAME} | ${STORE_TAGLINE}` },
  description: `Nikmati aneka kue kering premium khas rumahan dari ${STORE_NAME} Balikpapan. Tersedia Nastar, Kastengel, Putri Salju, dan varian cookies lezat lainnya.`,
  keywords: ['kue kering balikpapan', 'nastar premium', STORE_NAME.toLowerCase(), 'toko kue balikpapan', 'kue lebaran'],
  alternates: { canonical: '/' },
  openGraph: {
    title: `${STORE_NAME} - Toko Kue Kering Premium`,
    description: `Aneka kue kering premium khas rumahan dari ${STORE_NAME} Balikpapan.`,
    url: STORE_DOMAIN,
    siteName: STORE_NAME,
    locale: 'id_ID',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${STORE_NAME} - Toko Kue Kering Premium`,
    description: `Aneka kue kering premium khas rumahan dari ${STORE_NAME} Balikpapan.`,
  },
};

type BannerApi = {
  id: string;
  image_url: string;
  title?: string | null;
  link_url?: string | null;
  subtitle?: string | null;
  promo_code?: string | null;
  cta_text?: string | null;
};

type ProdukApi = {
  id: string;
  nama_produk: string;
  slug?: string | null;
  produk_varian: Array<{ id: string; price: number; img: string | null }>;
};

async function HomepageContent() {
  let banners: Banner[] = [];
  let products: Product[] = [];

  try {
    const res = await fetch(`${SERVER_API_URL}/public/storefront`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });

    if (res.ok) {
      const payload = await safeJson<{ banners?: BannerApi[]; products?: ProdukApi[] }>(res, {});
      banners = (payload.banners ?? []).map((b) => ({
        id: b.id,
        img: b.image_url,
        alt: b.title || 'Hero Banner DapoerDjawa',
        link: b.link_url ?? null,
        title: b.title || null,
        subtitle: b.subtitle || null,
        promoCode: b.promo_code || null,
        ctaText: b.cta_text || null,
      }));

      products = (payload.products ?? []).map((p) => {
        const variants = p.produk_varian ?? [];
        const minPrice = variants.length ? Math.min(...variants.map((v) => Number(v.price))) : 0;
        return {
          id: p.id,
          name: p.nama_produk,
          price: minPrice,
          img: variants[0]?.img ?? '/placeholder.png',
          link: `/product/${p.slug || p.id}`,
        };
      });
    }
  } catch (error) {
    console.error('Failed to fetch homepage data from local API:', error);
  }

  return <MainPageClient banners={banners} products={products} />;
}

export default function MainPage() {
  return (
    <Suspense fallback={<HomepageSkeleton />}>
      <HomepageContent />
    </Suspense>
  );
}
