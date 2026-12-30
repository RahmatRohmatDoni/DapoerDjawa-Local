import { HttpException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { PrismaService } from '../../prisma/prisma.service';
import { AnalyticsService } from './analytics.service';

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let prisma: {
    fpGrowthRule: { findMany: jest.Mock; deleteMany: jest.Mock; createMany: jest.Mock };
    produk: { findMany: jest.Mock; count: jest.Mock };
    produkVarian: { findMany: jest.Mock };
    order: { findMany: jest.Mock };
    $executeRaw: jest.Mock;
    $transaction: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      fpGrowthRule: { findMany: jest.fn(), deleteMany: jest.fn(), createMany: jest.fn() },
      produk: { findMany: jest.fn(), count: jest.fn() },
      produkVarian: { findMany: jest.fn() },
      order: { findMany: jest.fn() },
      $executeRaw: jest.fn().mockResolvedValue(1),
      $transaction: jest.fn(async (cb: (tx: unknown) => unknown) => cb(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<AnalyticsService>(AnalyticsService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('getRecommendations', () => {
    it('returns empty result for blank product name', async () => {
      const res = await service.getRecommendations('   ');
      expect(res).toEqual({ success: true, recommendations: [], source: 'none' });
    });

    it('returns deduplicated in-stock recommendations and caches them', async () => {
      prisma.fpGrowthRule.findMany
        .mockResolvedValueOnce([
          {
            product_a: 'Nastar Classic',
            product_b: 'Kastengel',
            product_c: null,
            support: 0.2,
            confidence: 0.8,
            lift: 1.5,
          },
        ])
        .mockResolvedValueOnce([
          {
            product_a: 'Nastar Classic, Putri Salju',
            product_b: 'Kastengel',
            product_c: 'Putri Salju',
            support: 0.1,
            confidence: 0.6,
            lift: 1.2,
          },
        ])
        .mockResolvedValueOnce([]); // aturan kebalikan (product_b) — tidak ada

      prisma.produk.findMany.mockResolvedValue([
        {
          id: 'prod-2',
          slug: 'kastengel',
          nama_produk: 'Kastengel',
          produk_varian: [{ id: 'v2', price: 85000, stok: 50, img: '/uploads/foto-produk/kastengel.png' }],
        },
      ]);

      const first = await service.getRecommendations('Nastar Classic');
      const second = await service.getRecommendations('nastar classic');

      expect(first.source).toBe('fp-growth');
      expect(first.recommendations).toHaveLength(1);
      expect(first.recommendations[0]).toEqual(
        expect.objectContaining({
          name: 'Kastengel',
          confidence: 0.8,
          price: 85000,
        }),
      );
      expect(second).toEqual(first);
      expect(prisma.fpGrowthRule.findMany).toHaveBeenCalledTimes(3);
      expect(prisma.produk.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [{ nama_produk: { contains: 'Kastengel' } }],
          },
        }),
      );
    });

    it('returns empty result on DB exception', async () => {
      prisma.fpGrowthRule.findMany.mockRejectedValue(new Error('DB offline'));
      const res = await service.getRecommendations('Nastar');
      expect(res.recommendations).toEqual([]);
    });
  });

  describe('getBatchRecommendations', () => {
    it('prioritizes rules matching all antecedents and excludes products already in cart', async () => {
      prisma.fpGrowthRule.findMany.mockResolvedValue([
        {
          product_a: 'Nastar Classic',
          product_b: 'Putri Salju',
          product_c: null,
          support: 0.2,
          confidence: 0.7,
          lift: 1.3,
        },
        {
          product_a: 'Nastar Classic, Kastengel',
          product_b: 'Lidah Kucing',
          product_c: 'Kastengel',
          support: 0.15,
          confidence: 0.65,
          lift: 1.4,
        },
        {
          product_a: 'Nastar Classic',
          product_b: 'Kastengel',
          product_c: null,
          support: 0.25,
          confidence: 0.9,
          lift: 1.6,
        },
      ]);

      prisma.produk.findMany.mockResolvedValue([
        {
          id: 'p3',
          slug: 'putri-salju',
          nama_produk: 'Putri Salju',
          produk_varian: [{ id: 'v3', ukuran: '500gr', price: 75000, stok: 20, img: '/a.png' }],
        },
        {
          id: 'p4',
          slug: 'lidah-kucing',
          nama_produk: 'Lidah Kucing',
          produk_varian: [{ id: 'v4', ukuran: '500gr', price: 70000, stok: 15, img: '/b.png' }],
        },
      ]);

      const res = await service.getBatchRecommendations(['Nastar Classic', 'Kastengel']);

      expect(res.source).toBe('fp-growth');
      expect(res.recommendations).toHaveLength(2);
      expect(res.recommendations[0]).toEqual(expect.objectContaining({ name: 'Putri Salju' }));
      expect(prisma.produk.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { nama_produk: { contains: 'Putri Salju' } },
              { nama_produk: { contains: 'Lidah Kucing' } },
            ],
          },
        }),
      );
    });
  });

  describe('getDashboardStats', () => {
    it('returns empty stats when no delivered orders exist', async () => {
      prisma.order.findMany.mockResolvedValue([]);
      prisma.produk.count.mockResolvedValue(12);
      prisma.fpGrowthRule.findMany.mockResolvedValue([]);
      prisma.produkVarian.findMany.mockResolvedValue([]);

      const stats = await service.getDashboardStats('all');

      expect(stats.success).toBe(true);
      expect(stats.totalOrders).toBe(0);
      expect(stats.totalProducts).toBe(12);
    });

    it('aggregates revenue, periodStats, charts, and topProducts for delivered orders', async () => {
      const now = new Date();
      prisma.order.findMany.mockResolvedValue([
        {
          id: 'o1',
          grand_total: 150000,
          created_at: now,
          order_items: [
            { product_name: 'Nastar Classic', price: 75000, qty: 2 },
          ],
        },
        {
          id: 'o2',
          grand_total: 85000,
          created_at: now,
          order_items: [
            { product_name: 'Kastengel', price: 85000, qty: 1 },
          ],
        },
      ]);
      prisma.produk.count.mockResolvedValue(12);
      prisma.fpGrowthRule.findMany.mockResolvedValue([
        {
          id: 'r1',
          product_a: 'Nastar Classic',
          product_b: 'Kastengel',
          product_c: null,
          support: 0.2,
          confidence: 0.8,
          lift: 1.5,
        },
      ]);
      prisma.produkVarian.findMany.mockResolvedValue([
        { img: '/nastar.png', produk: { nama_produk: 'Nastar Classic' } },
      ]);

      const stats = await service.getDashboardStats('thisMonth');

      expect(stats.totalRevenue).toBe(235000);
      expect(stats.totalOrders).toBe(2);
      expect(stats.periodStats.today.orders).toBe(2);
      expect(stats.topProducts[0]).toEqual(
        expect.objectContaining({ nama: 'Nastar Classic', terjual: 2, gambar: '/nastar.png' }),
      );
      expect(stats.activeRulesCount).toBe(1);
      // Must NOT filter by created_at even when timeframe is passed
      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: 'delivered' },
        }),
      );
    });

    it('keeps full allTime/thisYear stats accurate and handles prototype-key product names safely', async () => {
      const oldDate = new Date('2024-01-15T00:00:00Z');
      const now = new Date();
      prisma.order.findMany.mockResolvedValue([
        {
          id: 'o-old',
          grand_total: 100000,
          created_at: oldDate,
          order_items: [{ product_name: 'constructor', price: 50000, qty: 2 }],
        },
        {
          id: 'o-now',
          grand_total: 80000,
          created_at: now,
          order_items: [{ product_name: 'toString', price: 80000, qty: 1 }],
        },
      ]);
      prisma.produk.count.mockResolvedValue(2);
      prisma.fpGrowthRule.findMany.mockResolvedValue([]);
      prisma.produkVarian.findMany.mockResolvedValue([]);

      const stats = await service.getDashboardStats('thisMonth');
      expect(stats.totalRevenue).toBe(80000);
      expect(stats.totalOrders).toBe(1);
      expect(stats.periodStats.allTime).toEqual({ revenue: 180000, orders: 2 });
      expect(stats.topProducts[0]).toEqual(
        expect.objectContaining({ nama: 'toString', terjual: 1 }),
      );

      const allTime = await service.getDashboardStats();
      expect(allTime.totalRevenue).toBe(180000);
      expect(allTime.totalOrders).toBe(2);
      expect(allTime.topProducts[0]).toEqual(
        expect.objectContaining({ nama: 'constructor', terjual: 2 }),
      );
    });

    it('throws HttpException when Prisma query fails', async () => {
      prisma.order.findMany.mockRejectedValue(new Error('DB crash'));
      await expect(service.getDashboardStats('thisYear')).rejects.toThrow(HttpException);
    });
  });

  describe('generateFpGrowthRules', () => {
    it('wipes stale rules atomically when there are no delivered transactions', async () => {
      prisma.order.findMany.mockResolvedValue([]);
      prisma.fpGrowthRule.deleteMany.mockResolvedValue({ count: 3 });

      const res = await service.generateFpGrowthRules(0.03, 0.5);

      expect(res.success).toBe(true);
      expect(res.rulesGenerated).toBe(0);
      expect(res.totalRules).toBe(0);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.fpGrowthRule.deleteMany).toHaveBeenCalledWith({});
      expect(prisma.fpGrowthRule.createMany).not.toHaveBeenCalled();
    });

    it('mines rules and atomically replaces fp_growth_rules in a transaction', async () => {
      prisma.order.findMany.mockResolvedValue([
        { id: '1', order_items: [{ product_name: 'Nastar' }, { product_name: 'Kastengel' }] },
        { id: '2', order_items: [{ product_name: 'Nastar' }, { product_name: 'Kastengel' }] },
        { id: '3', order_items: [{ product_name: 'Nastar' }, { product_name: 'Kastengel' }] },
        { id: '4', order_items: [{ product_name: 'Putri Salju' }, { product_name: 'Lidah Kucing' }] },
        { id: '5', order_items: [{ product_name: 'Putri Salju' }, { product_name: 'Sagu Keju' }] },
      ]);
      prisma.fpGrowthRule.deleteMany.mockResolvedValue({ count: 0 });
      prisma.fpGrowthRule.createMany.mockResolvedValue({ count: 2 });

      const res = await service.generateFpGrowthRules(0.1, 0.5);

      expect(res.success).toBe(true);
      expect(res.rulesGenerated).toBeGreaterThan(0);
      expect(res.totalRules).toBe(res.rulesGenerated);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.fpGrowthRule.deleteMany).toHaveBeenCalled();
      expect(prisma.fpGrowthRule.createMany).toHaveBeenCalled();
    });

    it('rejects out-of-range FP-Growth parameters per PRD-018 (1%-50% support, 10%-100% confidence)', async () => {
      await expect(service.generateFpGrowthRules(0.005, 0.5)).rejects.toThrow(HttpException);
      await expect(service.generateFpGrowthRules(0.6, 0.5)).rejects.toThrow(HttpException);
      await expect(service.generateFpGrowthRules(0.03, 0.05)).rejects.toThrow(HttpException);
      await expect(service.generateFpGrowthRules(0.03, 1.2)).rejects.toThrow(HttpException);
    });
  });
});
