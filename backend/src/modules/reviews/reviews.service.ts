import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CurrentUserPayload } from '../../types';
import { CreateReviewDto, ReplyReviewDto } from './dto/review.dto';

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async createReview(productId: string, user: CurrentUserPayload, dto: CreateReviewDto) {
    const [product, profile, variant] = await Promise.all([
      this.prisma.produk.findUnique({ where: { id: productId }, select: { id: true } }),
      this.prisma.user.findUnique({
        where: { id_user: user.id },
        select: { nama_user: true },
      }),
      dto.varian_id
        ? this.prisma.produkVarian.findFirst({
            where: { id: dto.varian_id, produk_id: productId },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);

    if (!product) {
      throw new NotFoundException('Produk tidak ditemukan');
    }

    if (dto.varian_id && !variant) {
      throw new BadRequestException('Varian tidak sesuai dengan produk yang diulas');
    }

    try {
      const review = await this.prisma.review.create({
        data: {
          produk_id: productId,
          varian_id: dto.varian_id ?? null,
          user_id: user.id,
          user_name: profile?.nama_user || user.email.split('@')[0],
          rating: dto.rating,
          comment: dto.comment.trim(),
        },
      });
      return { success: true, data: review };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Anda sudah memberikan ulasan untuk produk ini.');
      }
      throw err;
    }
  }

  async replyReview(reviewId: string, dto: ReplyReviewDto) {
    const existing = await this.prisma.review.findUnique({ where: { id: reviewId } });
    if (!existing) {
      throw new NotFoundException('Ulasan tidak ditemukan');
    }
    const updated = await this.prisma.review.update({
      where: { id: reviewId },
      data: { reply: dto.reply.trim() },
    });
    return { success: true, data: updated };
  }

  async deleteReview(reviewId: string, user: CurrentUserPayload) {
    const existing = await this.prisma.review.findUnique({ where: { id: reviewId } });
    if (!existing) {
      throw new NotFoundException('Ulasan tidak ditemukan');
    }
    const isAdminOrOwner = user.role === 'admin' || user.role === 'owner';
    if (!isAdminOrOwner && existing.user_id !== user.id) {
      throw new ForbiddenException('Anda tidak memiliki izin menghapus ulasan ini');
    }
    await this.prisma.review.delete({ where: { id: reviewId } });
    return { success: true };
  }
}
