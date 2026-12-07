import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';

import { Footer } from '@/components/layout/Footer';
import { SERVER_API_URL, safeJson } from '@/lib/api';
import { escapeJsonLd } from '@/lib/sanitize';
import { STORE_DOMAIN, STORE_NAME } from '@/lib/store-defaults';
import DetailClient from './components/DetailClient';

export const dynamic = 'force-dynamic';

interface ProductApiDetail {
  product: {
    id: string;
    nama_produk: string;
    deskripsi: string | null;
    slug: string;
    foto_2: string | null;
  };
  variants: Array<{
    id: string;
    produk_id: string;
    ukuran: string;
    price: number;
    stok: number;
    berat: number;
    tinggi: number;
    diameter: number;
    img: string | null;
    foto_2: string | null;
    foto_3: string | null;
  }>;
  reviews: Array<{
    id: string;
    produk_id: string;
    varian_id: string | null;
    user_id: string;
    user_name: string;
    rating: number;
    comment: string;
    reply: string | null;
    created_at: string;
  }>;
  matchedByUuid: boolean;
}

async function fetchProductDetail(idOrSlug: string): Promise<ProductApiDetail | null> {
  try {
    const res = await fetch(`${SERVER_API_URL}/public/products/${encodeURIComponent(idOrSlug)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    return await safeJson<ProductApiDetail | null>(res, null);
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!id) return { title: 'URL Tidak Valid' };

  const detail = await fetchProductDetail(id);
  if (!detail?.product) notFound();

  const slug = detail.product.slug || id;
  const title = detail.product.nama_produk;
  const desc = detail.product.deskripsi?.trim() || '';
  const description = desc
    ? desc.length <= 150
      ? desc
      : desc.slice(0, desc.lastIndexOf(' ', 150) > 80 ? desc.lastIndexOf(' ', 150) : 150).trim()
    : `Kue kering premium dari ${STORE_NAME}`;

  const prices = detail.variants
    .map((v) => Number(v.price))
    .filter((p) => Number.isFinite(p) && p > 0);
  const minPrice = prices.length > 0 ? Math.min(...prices) : null;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `/product/${slug}`,
      type: 'article',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
    alternates: { canonical: `/product/${slug}` },
    other: {
      ...(minPrice !== null ? { 'product:price:amount': String(minPrice) } : {}),
      'product:price:currency': 'IDR',
    },
  };
}

export default async function DetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: idOrSlug } = await params;
  const detail = await fetchProductDetail(idOrSlug);

  if (!detail?.product) {
    notFound();
  }

  if (detail.matchedByUuid && detail.product.slug) {
    permanentRedirect(`/product/${detail.product.slug}`);
  }

  const productId = detail.product.id;
  const product = {
    id: detail.product.id,
    nama_produk: detail.product.nama_produk,
    deskripsi: detail.product.deskripsi ?? '',
    foto_2: detail.product.foto_2,
    foto_3: detail.variants[0]?.foto_3 ?? null,
    variants: detail.variants,
  };

  let fpGrowthProducts: Array<{
    id: string;
    slug?: string;
    name: string;
    price: number;
    image: string;
    confidence: number;
    support: number;
  }> = [];
  let recommendationSource = 'none';

  try {
    const recRes = await fetch(
      `${SERVER_API_URL}/analytics/recommendations?product=${encodeURIComponent(product.nama_produk)}`,
      { cache: 'no-store', signal: AbortSignal.timeout(5000) },
    );
    if (recRes.ok) {
      const recData = await safeJson<{
        success?: boolean;
        recommendations?: typeof fpGrowthProducts;
        source?: string;
      }>(recRes);

      if (recData.success && recData.recommendations?.length) {
        fpGrowthProducts = recData.recommendations;
        recommendationSource = recData.source || 'none';
      }
    }
  } catch (err) {
    console.error('[FP-Growth] Gagal fetch rekomendasi:', err instanceof Error ? err.message : err);
  }

  let fallbackProducts: Array<{ id: string; slug: string; name: string; price: number; image: string }> = [];
  try {
    const excludeSet = new Set([productId, ...fpGrowthProducts.map((p) => p.id)]);
    const listRes = await fetch(`${SERVER_API_URL}/public/products?exclude=${encodeURIComponent(productId)}&limit=10`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (listRes.ok) {
      const listJson = await safeJson<{
        data?: Array<{
          id: string;
          nama_produk: string;
          slug?: string | null;
          produk_varian: Array<{ price: number; img: string | null }>;
        }>;
      }>(listRes, {});
      fallbackProducts = (listJson.data ?? [])
        .filter((rp) => !excludeSet.has(rp.id))
        .slice(0, 5)
        .map((rp) => {
          const variant = rp.produk_varian?.[0];
          return {
            id: rp.id,
            slug: rp.slug || rp.id,
            name: rp.nama_produk,
            price: variant?.price || 0,
            image: variant?.img || '/placeholder.png',
          };
        });
    }
  } catch {
    fallbackProducts = [];
  }

  const offers = product.variants.map((v) => ({
    '@type': 'Offer' as const,
    sku: v.id,
    price: v.price,
    priceCurrency: 'IDR',
    availability: v.stok > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    itemCondition: 'https://schema.org/NewCondition',
  }));

  const rawPrimaryImage =
    product.foto_2 ||
    product.variants.find((v) => v.foto_2)?.foto_2 ||
    product.variants.find((v) => v.img)?.img ||
    undefined;
  const primaryImage = rawPrimaryImage?.startsWith('/')
    ? `${STORE_DOMAIN}${rawPrimaryImage}`
    : rawPrimaryImage;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.nama_produk,
    ...(primaryImage ? { image: primaryImage } : {}),
    description: product.deskripsi,
    brand: { '@type': 'Brand', name: 'DapoerDjawa' },
    sku: product.id,
    category: 'Kue Kering',
    offers: {
      '@type': 'AggregateOffer',
      lowPrice: product.variants.length > 0 ? Math.min(...product.variants.map((v) => v.price)) : 0,
      highPrice: product.variants.length > 0 ? Math.max(...product.variants.map((v) => v.price)) : 0,
      priceCurrency: 'IDR',
      offerCount: product.variants.length,
      availability: product.variants.some((v) => v.stok > 0)
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      offers,
    },
  };

  const safeJsonLd = escapeJsonLd(jsonLd);

  return (
    <section className="min-h-screen bg-white selection:bg-[#111111] selection:text-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd }} />
      <main className="mx-auto max-w-360 px-4 md:px-6 pt-24 md:pt-32 pb-10 md:pb-16">
        <DetailClient
          product={product}
          initialReviews={detail.reviews}
          fpGrowthProducts={fpGrowthProducts}
          fallbackProducts={fallbackProducts}
          recommendationSource={recommendationSource}
        />
      </main>
      <Footer />
    </section>
  );
}
