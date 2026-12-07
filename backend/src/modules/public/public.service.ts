import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class PublicService {
  constructor(private readonly prisma: PrismaService) {}

  private serializeVariant(v: {
    id: string;
    produk_id: string;
    ukuran: string;
    price: unknown;
    stok: number;
    berat: number;
    tinggi: unknown;
    diameter: unknown;
    img: string | null;
    foto_2: string | null;
    foto_3: string | null;
    created_at: Date;
  }) {
    return {
      id: v.id,
      produk_id: v.produk_id,
      ukuran: v.ukuran,
      price: Number(v.price),
      stok: v.stok,
      berat: v.berat,
      tinggi: v.tinggi != null ? Number(v.tinggi) : 7,
      diameter: v.diameter != null ? Number(v.diameter) : 9,
      img: v.img,
      foto_2: v.foto_2,
      foto_3: v.foto_3,
      created_at: v.created_at,
    };
  }

  async getActiveBanners() {
    return this.prisma.heroBanner.findMany({
      where: { is_active: true },
      orderBy: [{ sort_order: 'asc' }, { created_at: 'asc' }],
    });
  }

  async getProducts(excludeId?: string, limit?: number) {
    const safeLimit = limit && Number.isFinite(limit) && limit > 0 ? Math.min(Math.floor(limit), 100) : undefined;
    const products = await this.prisma.produk.findMany({
      where: excludeId && UUID_RE.test(excludeId) ? { id: { not: excludeId } } : undefined,
      include: {
        produk_varian: {
          orderBy: [{ price: 'asc' }, { ukuran: 'asc' }],
        },
      },
      orderBy: { created_at: 'asc' },
      ...(safeLimit ? { take: safeLimit } : {}),
    });

    return products.map((p) => ({
      id: p.id,
      nama_produk: p.nama_produk,
      deskripsi: p.deskripsi,
      slug: p.slug,
      foto_2: p.foto_2,
      created_at: p.created_at,
      produk_varian: p.produk_varian.map((v) => this.serializeVariant(v)),
    }));
  }

  async getStorefront() {
    const [banners, products] = await Promise.all([
      this.getActiveBanners(),
      this.getProducts(),
    ]);
    return { banners, products };
  }

  async getProductByIdOrSlug(idOrSlug: string) {
    const key = idOrSlug.trim();
    const isUuid = UUID_RE.test(key);

    const product = isUuid
      ? await this.prisma.produk.findUnique({
          where: { id: key },
          include: {
            produk_varian: { orderBy: [{ price: 'asc' }, { ukuran: 'asc' }] },
            reviews: { orderBy: { created_at: 'desc' } },
          },
        })
      : await this.prisma.produk.findUnique({
          where: { slug: key },
          include: {
            produk_varian: { orderBy: [{ price: 'asc' }, { ukuran: 'asc' }] },
            reviews: { orderBy: { created_at: 'desc' } },
          },
        });

    if (!product) {
      throw new NotFoundException('Produk tidak ditemukan');
    }

    return {
      product: {
        id: product.id,
        nama_produk: product.nama_produk,
        deskripsi: product.deskripsi,
        slug: product.slug,
        foto_2: product.foto_2,
        created_at: product.created_at,
      },
      variants: product.produk_varian.map((v) => this.serializeVariant(v)),
      reviews: product.reviews.map((r) => ({
        id: r.id,
        produk_id: r.produk_id,
        varian_id: r.varian_id,
        user_id: r.user_id,
        user_name: r.user_name,
        rating: r.rating,
        comment: r.comment,
        reply: r.reply,
        created_at: r.created_at,
      })),
      matchedByUuid: isUuid,
    };
  }
}
