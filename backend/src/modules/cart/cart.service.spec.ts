import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { CartService } from './cart.service';

describe('CartService', () => {
  let service: CartService;
  let prisma: {
    cartItem: {
      findMany: jest.Mock;
      aggregate: jest.Mock;
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      deleteMany: jest.Mock;
    };
    produkVarian: { findUnique: jest.Mock };
    $executeRaw: jest.Mock;
    $transaction: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      cartItem: {
        findMany: jest.fn(),
        aggregate: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        deleteMany: jest.fn(),
      },
      produkVarian: { findUnique: jest.fn() },
      $executeRaw: jest.fn().mockResolvedValue(1),
      $transaction: jest.fn(async (cb: (tx: unknown) => unknown) => cb(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [CartService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<CartService>(CartService);
  });

  it('lists serialized cart items and aggregates cart count', async () => {
    prisma.cartItem.findMany.mockResolvedValue([
      {
        id: 'ci-1',
        user_id: 'u1',
        variant_id: 'v1',
        qty: 2,
        created_at: new Date(),
        produk_varian: {
          id: 'v1',
          produk_id: 'p1',
          ukuran: '500gr',
          price: 85000,
          stok: 50,
          berat: 550,
          img: '/uploads/foto-produk/main.png',
          produk: { id: 'p1', nama_produk: 'Nastar', slug: 'nastar' },
        },
      },
    ]);
    const items = await service.getCart('u1');
    expect(items[0].produk_varian.price).toBe(85000);

    prisma.cartItem.aggregate.mockResolvedValue({ _sum: { qty: 3 } });
    expect(await service.getCartCount('u1')).toEqual({ count: 3 });
  });

  it('adds, updates, removes, and clears cart items with stock enforcement', async () => {
    prisma.produkVarian.findUnique.mockResolvedValueOnce(null);
    await expect(service.addItem('u1', { variant_id: 'v1', qty: 1 })).rejects.toThrow(NotFoundException);

    prisma.produkVarian.findUnique.mockResolvedValueOnce({ id: 'v1', stok: 0 });
    await expect(service.addItem('u1', { variant_id: 'v1', qty: 1 })).rejects.toThrow(BadRequestException);

    prisma.produkVarian.findUnique.mockResolvedValue({ id: 'v1', stok: 5 });
    prisma.cartItem.findUnique.mockResolvedValueOnce({ id: 'ci-1', qty: 4 });
    await expect(service.addItem('u1', { variant_id: 'v1', qty: 2 })).rejects.toThrow(BadRequestException);

    prisma.cartItem.findUnique.mockResolvedValueOnce(null);
    prisma.cartItem.create.mockResolvedValue({ id: 'ci-1', qty: 2 });
    const added = await service.addItem('u1', { variant_id: 'v1', qty: 2 });
    expect(added.success).toBe(true);

    prisma.cartItem.findFirst.mockResolvedValueOnce({ id: 'ci-1', produk_varian: { stok: 5 } });
    prisma.cartItem.update.mockResolvedValue({ id: 'ci-1', qty: 3 });
    const updated = await service.updateItem('u1', 'ci-1', { qty: 3 });
    expect(updated.data.qty).toBe(3);

    prisma.cartItem.deleteMany.mockResolvedValueOnce({ count: 1 });
    expect(await service.removeItem('u1', 'ci-1')).toEqual({ success: true });

    prisma.cartItem.deleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.removeItem('u1', 'missing')).rejects.toThrow(NotFoundException);

    prisma.cartItem.deleteMany.mockResolvedValueOnce({ count: 2 });
    expect(await service.clearCart('u1')).toEqual({ success: true });
  });

  it('caps accumulated cart item quantity at 999 and retries once on concurrent P2002', async () => {
    prisma.produkVarian.findUnique.mockResolvedValue({ id: 'v1', stok: 5000 });
    prisma.cartItem.findUnique.mockResolvedValueOnce({ id: 'ci-1', qty: 990 });
    await expect(service.addItem('u1', { variant_id: 'v1', qty: 20 })).rejects.toThrow(
      BadRequestException,
    );

    // Concurrent first-add race: attempt 1 hits P2002 on create, attempt 2 locks & updates existing row
    prisma.cartItem.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'ci-1', qty: 2 });
    prisma.cartItem.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique', { code: 'P2002', clientVersion: '6.19.0' }),
    );
    prisma.cartItem.update.mockResolvedValueOnce({ id: 'ci-1', qty: 4 });

    const retried = await service.addItem('u1', { variant_id: 'v1', qty: 2 });
    expect(retried.success).toBe(true);
    expect(retried.data.qty).toBe(4);
    expect(prisma.$transaction).toHaveBeenCalledTimes(3);
  });
});
