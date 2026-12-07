import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { PrismaService } from '../../prisma/prisma.service';
import { CurrentUserPayload } from '../../types';
import { PublicService } from '../public/public.service';
import { CreateReviewDto, ReplyReviewDto } from './dto/review.dto';
import { ReviewsService } from './reviews.service';

describe('ReviewsService & PublicService', () => {
  let reviewsService: ReviewsService;
  let publicService: PublicService;
  let prisma: any;

  const customer: CurrentUserPayload = { id: 'u1', email: 'budi@gmail.com', role: 'user' };
  const admin: CurrentUserPayload = { id: 'a1', email: 'admin@gmail.com', role: 'admin' };

  beforeEach(async () => {
    prisma = {
      produk: { findUnique: jest.fn(), findMany: jest.fn() },
      produkVarian: { findFirst: jest.fn() },
      user: { findUnique: jest.fn() },
      review: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), delete: jest.fn() },
      heroBanner: { findMany: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReviewsService,
        PublicService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    reviewsService = module.get<ReviewsService>(ReviewsService);
    publicService = module.get<PublicService>(PublicService);
  });

  it('creates, replies, and enforces ownership when deleting reviews', async () => {
    prisma.produk.findUnique.mockResolvedValueOnce({ id: 'p1' });
    prisma.user.findUnique.mockResolvedValueOnce({ nama_user: 'Budi' });
    prisma.review.create.mockResolvedValueOnce({ id: 'r1', rating: 5, comment: 'Enak!' });

    const created = await reviewsService.createReview('p1', customer, {
      rating: 5,
      comment: 'Enak!',
    });
    expect(created.success).toBe(true);

    prisma.produk.findUnique.mockResolvedValueOnce({ id: 'p1' });
    prisma.user.findUnique.mockResolvedValueOnce({ nama_user: 'Budi' });
    prisma.review.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique', { code: 'P2002', clientVersion: '6.19.0' }),
    );
    await expect(
      reviewsService.createReview('p1', customer, { rating: 5, comment: 'Dup' }),
    ).rejects.toThrow(ConflictException);

    prisma.review.findUnique.mockResolvedValueOnce({ id: 'r1', user_id: 'u1' });
    prisma.review.update.mockResolvedValueOnce({ id: 'r1', reply: 'Terima kasih!' });
    const replied = await reviewsService.replyReview('r1', { reply: 'Terima kasih!' });
    expect(replied.data.reply).toBe('Terima kasih!');

    prisma.review.findUnique.mockResolvedValueOnce({ id: 'r1', user_id: 'other-user' });
    await expect(reviewsService.deleteReview('r1', customer)).rejects.toThrow(ForbiddenException);

    prisma.review.findUnique.mockResolvedValueOnce({ id: 'r1', user_id: 'other-user' });
    prisma.review.delete.mockResolvedValueOnce({});
    expect(await reviewsService.deleteReview('r1', admin)).toEqual({ success: true });
  });

  it('rejects mismatched varian_id and rejects whitespace-only review/reply DTOs', async () => {
    prisma.produk.findUnique.mockResolvedValueOnce({ id: 'p1' });
    prisma.user.findUnique.mockResolvedValueOnce({ nama_user: 'Budi' });
    prisma.produkVarian.findFirst.mockResolvedValueOnce(null);

    await expect(
      reviewsService.createReview('p1', customer, {
        varian_id: '22222222-2222-4222-8222-222222222222',
        rating: 5,
        comment: 'Mantap!',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.review.create).not.toHaveBeenCalled();

    prisma.produk.findUnique.mockResolvedValueOnce({ id: 'p1' });
    prisma.user.findUnique.mockResolvedValueOnce({ nama_user: 'Budi' });
    prisma.produkVarian.findFirst.mockResolvedValueOnce({ id: '33333333-3333-4333-8333-333333333333' });
    prisma.review.create.mockResolvedValueOnce({ id: 'r2', rating: 5, comment: 'Mantap!' });

    const ok = await reviewsService.createReview('p1', customer, {
      varian_id: '33333333-3333-4333-8333-333333333333',
      rating: 5,
      comment: 'Mantap!',
    });
    expect(ok.success).toBe(true);

    const blankReview = plainToInstance(CreateReviewDto, { rating: 5, comment: '     ' });
    expect(validateSync(blankReview)).toHaveLength(1);

    const blankReply = plainToInstance(ReplyReviewDto, { reply: '   ' });
    expect(validateSync(blankReply)).toHaveLength(1);
  });

  it('fetches storefront data and product detail by slug or UUID', async () => {
    const sampleProduct = {
      id: '11111111-1111-4111-8111-111111111111',
      nama_produk: 'Nastar Classic',
      deskripsi: 'Kue nastar',
      slug: 'nastar-classic',
      foto_2: null,
      created_at: new Date(),
      produk_varian: [
        {
          id: 'v1',
          produk_id: '11111111-1111-4111-8111-111111111111',
          ukuran: '500gr',
          price: 85000,
          stok: 50,
          berat: 550,
          tinggi: 7,
          diameter: 9,
          img: '/uploads/foto-produk/main.png',
          foto_2: null,
          foto_3: null,
          created_at: new Date(),
        },
      ],
      reviews: [],
    };
    prisma.heroBanner.findMany.mockResolvedValue([{ id: 'b1', title: 'Lebaran' }]);
    prisma.produk.findMany.mockResolvedValue([sampleProduct]);

    const storefront = await publicService.getStorefront();
    expect(storefront.banners).toHaveLength(1);
    expect(storefront.products[0].produk_varian[0].price).toBe(85000);

    prisma.produk.findUnique.mockResolvedValueOnce(sampleProduct);
    const bySlug = await publicService.getProductByIdOrSlug('nastar-classic');
    expect(bySlug.matchedByUuid).toBe(false);
    expect(bySlug.variants).toHaveLength(1);

    prisma.produk.findUnique.mockResolvedValueOnce(null);
    await expect(publicService.getProductByIdOrSlug('missing')).rejects.toThrow(NotFoundException);
  });
});
