import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AddCartItemDto, UpdateCartItemDto } from './dto/cart.dto';

const MAX_CART_ITEM_QTY = 999;

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async getCart(userId: string) {
    const items = await this.prisma.cartItem.findMany({
      where: { user_id: userId },
      include: {
        produk_varian: {
          include: {
            produk: {
              select: { id: true, nama_produk: true, slug: true },
            },
          },
        },
      },
      orderBy: { created_at: 'asc' },
    });

    return items.map((item) => ({
      id: item.id,
      user_id: item.user_id,
      variant_id: item.variant_id,
      qty: item.qty,
      created_at: item.created_at,
      produk_varian: {
        id: item.produk_varian.id,
        produk_id: item.produk_varian.produk_id,
        ukuran: item.produk_varian.ukuran,
        price: Number(item.produk_varian.price),
        stok: item.produk_varian.stok,
        berat: item.produk_varian.berat,
        img: item.produk_varian.img,
        produk: item.produk_varian.produk,
      },
    }));
  }

  async getCartCount(userId: string): Promise<{ count: number }> {
    const agg = await this.prisma.cartItem.aggregate({
      where: { user_id: userId },
      _sum: { qty: true },
    });
    return { count: agg._sum.qty ?? 0 };
  }

  async addItem(userId: string, dto: AddCartItemDto) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const saved = await this.prisma.$transaction(async (tx) => {
          const variant = await tx.produkVarian.findUnique({
            where: { id: dto.variant_id },
            include: { produk: { select: { nama_produk: true } } },
          });
          if (!variant) {
            throw new NotFoundException('Varian produk tidak ditemukan');
          }
          if (variant.stok <= 0) {
            throw new BadRequestException('Stok produk sedang habis');
          }

          if (typeof tx.$executeRaw === 'function') {
            await tx.$executeRaw`SELECT id FROM cart_items WHERE user_id = ${userId}::uuid AND variant_id = ${dto.variant_id}::uuid FOR UPDATE`;
          }

          const existing = await tx.cartItem.findUnique({
            where: { user_id_variant_id: { user_id: userId, variant_id: dto.variant_id } },
          });

          const newQty = (existing?.qty ?? 0) + dto.qty;
          const maxAllowed = Math.min(variant.stok, MAX_CART_ITEM_QTY);
          if (newQty > maxAllowed) {
            if (newQty > variant.stok) {
              throw new BadRequestException(`Stok tidak mencukupi. Tersisa ${variant.stok} toples.`);
            }
            throw new BadRequestException(
              `Maksimal ${MAX_CART_ITEM_QTY} toples per item di keranjang.`,
            );
          }

          return existing
            ? tx.cartItem.update({
                where: { id: existing.id },
                data: { qty: newQty },
              })
            : tx.cartItem.create({
                data: {
                  user_id: userId,
                  variant_id: dto.variant_id,
                  qty: newQty,
                },
              });
        });

        return { success: true, data: saved };
      } catch (err) {
        if (
          attempt === 0 &&
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002'
        ) {
          continue;
        }
        throw err;
      }
    }

    throw new BadRequestException('Gagal menambahkan produk ke keranjang, silakan coba lagi.');
  }

  async updateItem(userId: string, itemId: string, dto: UpdateCartItemDto) {
    const existing = await this.prisma.cartItem.findFirst({
      where: { id: itemId, user_id: userId },
      include: { produk_varian: true },
    });
    if (!existing) {
      throw new NotFoundException('Item keranjang tidak ditemukan');
    }
    if (dto.qty > existing.produk_varian.stok) {
      throw new BadRequestException(`Stok tidak mencukupi. Tersisa ${existing.produk_varian.stok} toples.`);
    }

    const updated = await this.prisma.cartItem.update({
      where: { id: itemId },
      data: { qty: dto.qty },
    });

    return { success: true, data: updated };
  }

  async removeItem(userId: string, itemId: string) {
    const deleted = await this.prisma.cartItem.deleteMany({
      where: { id: itemId, user_id: userId },
    });
    if (deleted.count === 0) {
      throw new NotFoundException('Item keranjang tidak ditemukan');
    }
    return { success: true };
  }

  async clearCart(userId: string) {
    await this.prisma.cartItem.deleteMany({ where: { user_id: userId } });
    return { success: true };
  }
}
