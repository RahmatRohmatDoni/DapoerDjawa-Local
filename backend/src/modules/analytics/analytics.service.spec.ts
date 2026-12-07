import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, HttpException } from '@nestjs/common';

import { AnalyticsService } from './analytics.service';
import { SupabaseService } from '../../config/supabase.config';

// ---------------------------------------------------------------------------
// Chainable Supabase mock — each from() call returns a fresh chain
// ---------------------------------------------------------------------------

interface MockChain {
  [k: string]: jest.Mock | ((val: unknown) => void);
  _resolve: (val: unknown) => void;
}

function makeChain(): MockChain {
  let _resolve: (val: unknown) => void;
  const pending = new Promise((res) => { _resolve = res; });

  const self: Record<string, unknown> = {};
  const methods = [
    'from', 'select', 'insert', 'delete', 'update',
    'eq', 'neq', 'in', 'not', 'ilike', 'gte', 'lte', 'or',
    'order', 'limit', 'range', 'single', 'maybeSingle',
  ];
  for (const m of methods) {
    self[m] = jest.fn().mockReturnValue(self);
  }
  // Make chain thenable for `await chain`
  self['then'] = (onfulfilled: (v: unknown) => unknown, onrejected?: (e: unknown) => unknown) =>
    pending.then(onfulfilled, onrejected);
  self['_resolve'] = _resolve!;

  return self as unknown as MockChain;
}

function tick() {
  return new Promise((r) => setImmediate(r));
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let chains: MockChain[];

  beforeEach(async () => {
    chains = [];

    const mockSupabase = {
      adminClient: new Proxy({} as Record<string, unknown>, {
        get: (_t, prop: string) => {
          if (prop === 'from') {
            return (...args: unknown[]) => {
              const c = makeChain();
              c.from(args[0]);
              chains.push(c);
              return c;
            };
          }
          if (prop === 'rpc') return jest.fn();
          return undefined;
        },
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        { provide: SupabaseService, useValue: mockSupabase },
      ],
    }).compile();

    service = module.get<AnalyticsService>(AnalyticsService);
  });

  const EMPTY = { success: true, recommendations: [], source: 'none' };

  // =========================================================================
  // getRecommendations
  // =========================================================================
  describe('getRecommendations', () => {
    it('returns EMPTY_RESULT for empty string', async () => {
      expect(await service.getRecommendations('')).toEqual(EMPTY);
      expect(await service.getRecommendations('   ')).toEqual(EMPTY);
    });

    it('returns EMPTY_RESULT when no rules found', async () => {
      // getRecommendations fires 2 parallel from() calls (rules2, rules3)
      const p = service.getRecommendations('Nastar Classic');
      await tick();
      // chain 0 = fp_growth_rules (rules2)
      // chain 1 = fp_growth_rules (rules3)
      chains[0]._resolve({ data: [], error: null });
      chains[1]._resolve({ data: [], error: null });
      const result = await p;
      expect(result).toEqual(EMPTY);
    });

    it('returns recommendations for valid product with rules', async () => {
      const rules2 = [
        { product_a: 'Nastar Classic', product_b: 'Kastengel Keju', product_c: null, support: 0.3, confidence: 0.8, lift: 1.5 },
        { product_a: 'Nastar Classic', product_b: 'Lidah Kucing', product_c: null, support: 0.2, confidence: 0.6, lift: 1.2 },
      ];

      const p = service.getRecommendations('Nastar Classic');
      await tick();
      // chain 0 = rules2, chain 1 = rules3
      chains[0]._resolve({ data: rules2, error: null });
      chains[1]._resolve({ data: [], error: null });
      await tick();
      // chain 2 = produk lookup (.in)
      const produkData = [
        { id: 'p1', nama_produk: 'Kastengel Keju' },
        { id: 'p2', nama_produk: 'Lidah Kucing' },
      ];
      chains[2]._resolve({ data: produkData, error: null });
      await tick();
      // chain 3 = produk_varian lookup (.in)
      const varianData = [
        { produk_id: 'p1', price: 5000, img: '/kastengel-keju.jpg', stok: 10 },
        { produk_id: 'p2', price: 3000, img: '/lidah-kucing.jpg', stok: 5 },
      ];
      chains[3]._resolve({ data: varianData, error: null });

      const result = await p;
      expect(result.success).toBe(true);
      expect(result.source).toBe('fp-growth');
      expect(result.recommendations.length).toBe(2);
      expect((result.recommendations as Array<{ slug: string }>)[0].slug).toBe('p1');
    });

    it('returns EMPTY_RESULT on Supabase error', async () => {
      const p = service.getRecommendations('Lidah Kucing');
      await tick();
      chains[0]._resolve({ data: null, error: { message: 'DB down' } });
      chains[1]._resolve({ data: [], error: null });
      const result = await p;
      expect(result).toEqual(EMPTY);
    });

    it('serves cached result on second call', async () => {
      // First call — returns recommendations
      const rules2 = [{ product_a: 'Putri Salju', product_b: 'Kastengel Keju', product_c: null, support: 0.3, confidence: 0.8, lift: 1.5 }];
      const p1 = service.getRecommendations('Putri Salju');
      await tick();
      chains[0]._resolve({ data: rules2, error: null });
      chains[1]._resolve({ data: [], error: null });
      await tick();
      chains[2]._resolve({ data: [{ id: 'p1', nama_produk: 'Kastengel Keju' }], error: null });
      await tick();
      chains[3]._resolve({ data: [{ produk_id: 'p1', price: 5000, img: '/k.jpg', stok: 5 }], error: null });
      const result1 = await p1;
      expect(result1.source).toBe('fp-growth');

      // Record chain count before second call
      const chainCountBefore = chains.length;

      // Second call — should hit cache, no new Supabase calls
      const result2 = await service.getRecommendations('Putri Salju');
      expect(result2).toEqual(result1);
      expect(chains.length).toBe(chainCountBefore); // no new chains created
    });

    it('excludes self-recommendation', async () => {
      const rules2 = [
        { product_a: 'Nastar Classic', product_b: 'Nastar Classic', product_c: null, support: 0.5, confidence: 0.9, lift: 2.0 },
        { product_a: 'Nastar Classic', product_b: 'Kastengel Keju', product_c: null, support: 0.3, confidence: 0.7, lift: 1.5 },
      ];

      const p = service.getRecommendations('Nastar Classic');
      await tick();
      chains[0]._resolve({ data: rules2, error: null });
      chains[1]._resolve({ data: [], error: null });
      await tick();
      chains[2]._resolve({ data: [{ id: 'p1', nama_produk: 'Kastengel Keju' }], error: null });
      await tick();
      chains[3]._resolve({ data: [{ produk_id: 'p1', price: 5000, img: '/k.jpg', stok: 5 }], error: null });

      const result = await p;
      const names = (result.recommendations as Array<{ name: string }>).map((r) => r.name);
      expect(names).not.toContain('Nastar Classic');
      expect(names).toContain('Kastengel Keju');
    });

    it('matches 2-itemset rules case-insensitively', async () => {
      const rules2 = [
        { product_a: 'Nastar Classic', product_b: 'Kastengel Keju', product_c: null, support: 0.3, confidence: 0.8, lift: 1.5 },
      ];

      const p = service.getRecommendations('nastar classic');
      await tick();
      expect(chains[0].ilike).toHaveBeenCalledWith('product_a', 'nastar classic');
      chains[0]._resolve({ data: rules2, error: null });
      chains[1]._resolve({ data: [], error: null });
      await tick();
      chains[2]._resolve({ data: [{ id: 'p1', nama_produk: 'Kastengel Keju' }], error: null });
      await tick();
      chains[3]._resolve({ data: [{ produk_id: 'p1', price: 5000, img: '/k.jpg', stok: 5 }], error: null });

      const result = await p;
      expect(result.recommendations).toHaveLength(1);
    });
  });

  // =========================================================================
  // getBatchRecommendations
  // =========================================================================
  describe('getBatchRecommendations', () => {
    it('returns EMPTY_RESULT for empty array', async () => {
      expect(await service.getBatchRecommendations([])).toEqual(EMPTY);
    });

    it('returns EMPTY_RESULT when Supabase errors', async () => {
      const p = service.getBatchRecommendations(['Nastar Classic']);
      await tick();
      chains[0]._resolve({ data: null, error: { message: 'timeout' } });
      const result = await p;
      expect(result).toEqual(EMPTY);
    });

    it('filters out cart items from recommendations', async () => {
      const rules = [
        { product_a: 'Nastar Classic', product_b: 'Kastengel Keju', product_c: null, support: 0.3, confidence: 0.8, lift: 1.5 },
        { product_a: 'Nastar Classic', product_b: 'Nastar Classic', product_c: null, support: 0.3, confidence: 0.9, lift: 2.0 },
      ];

      const p = service.getBatchRecommendations(['Nastar Classic']);
      await tick();
      chains[0]._resolve({ data: rules, error: null });
      await tick();
      chains[1]._resolve({ data: [{ id: 'p1', nama_produk: 'Kastengel Keju' }], error: null });
      await tick();
      chains[2]._resolve({ data: [{ id: 'v1', produk_id: 'p1', price: 5000, img: '/k.jpg', ukuran: '300gr', stok: 10 }], error: null });

      const result = await p;
      expect(result.success).toBe(true);
      const names = (result.recommendations as Array<{ name: string }>).map((r) => r.name);
      expect(names).not.toContain('Nastar Classic');
      expect(names).toContain('Kastengel Keju');
    });

    it('returns EMPTY_RESULT when no rules exist', async () => {
      const p = service.getBatchRecommendations(['Sagu Keju']);
      await tick();
      chains[0]._resolve({ data: [], error: null });
      const result = await p;
      expect(result).toEqual(EMPTY);
    });

    it('limits to 6 recommendations', async () => {
      // 7 rules with unique product_b — should cap at 6
      const rules = Array.from({ length: 7 }, (_, i) => ({
        product_a: 'Nastar Classic', product_b: `Produk${i}`, product_c: null,
        support: 0.3, confidence: 0.8 - i * 0.05, lift: 1.5,
      }));

      const p = service.getBatchRecommendations(['Nastar Classic']);
      await tick();
      chains[0]._resolve({ data: rules, error: null });
      await tick();
      const produkData = rules.map((r, i) => ({ id: `p${i}`, nama_produk: r.product_b }));
      chains[1]._resolve({ data: produkData, error: null });
      await tick();
      const varianData = rules.map((r, i) => ({
        id: `v${i}`, produk_id: `p${i}`, price: 5000, img: '/img.jpg', ukuran: '300gr', stok: 10,
      }));
      chains[2]._resolve({ data: varianData, error: null });

      const result = await p;
      expect(result.success).toBe(true);
      expect((result.recommendations as unknown[]).length).toBeLessThanOrEqual(6);
    });

    it('matches 3-itemset rules when antecedent is in cart', async () => {
      const rules = [
        {
          product_a: 'Nastar Classic, Putri Salju',
          product_b: 'Nastar Daun',
          product_c: 'Putri Salju',
          support: 0.04,
          confidence: 0.72,
          lift: 1.8,
        },
      ];

      const p = service.getBatchRecommendations(['Nastar Classic']);
      await tick();
      chains[0]._resolve({ data: rules, error: null });
      await tick();
      chains[1]._resolve({ data: [{ id: 'p2', nama_produk: 'Nastar Daun', slug: 'nastar-daun' }], error: null });
      await tick();
      chains[2]._resolve({ data: [{ id: 'v2', produk_id: 'p2', price: 75000, img: '/nd.png', ukuran: '300gr', stok: 12 }], error: null });

      const result = await p;
      expect(result.success).toBe(true);
      expect(result.source).toBe('fp-growth');
      expect((result.recommendations as unknown[])[0]).toMatchObject({
        name: 'Nastar Daun',
        slug: 'nastar-daun',
      });
    });

    it('filters out-of-stock products BEFORE slicing top 6 recommendations', async () => {
      // 8 candidate rules; top 2 are out-of-stock -> should still return 6 in-stock items (Produk2..Produk7)
      const rules = Array.from({ length: 8 }, (_, i) => ({
        product_a: 'Nastar Classic',
        product_b: `Produk${i}`,
        product_c: null,
        support: 0.3,
        confidence: 0.9 - i * 0.05,
        lift: 1.5,
      }));

      const p = service.getBatchRecommendations(['Nastar Classic']);
      await tick();
      chains[0]._resolve({ data: rules, error: null });
      await tick();
      chains[1]._resolve({ data: rules.map((r, i) => ({ id: `p${i}`, nama_produk: r.product_b })), error: null });
      await tick();
      chains[2]._resolve({
        data: rules.map((_, i) => ({
          id: `v${i}`,
          produk_id: `p${i}`,
          price: 5000,
          img: '/img.jpg',
          ukuran: '300gr',
          stok: i < 2 ? 0 : 10, // first 2 out of stock
        })),
        error: null,
      });

      const result = await p;
      const recs = result.recommendations as Array<{ name: string }>;
      expect(recs).toHaveLength(6);
      expect(recs.map((r) => r.name)).not.toContain('Produk0');
      expect(recs.map((r) => r.name)).not.toContain('Produk1');
      expect(recs.map((r) => r.name)).toContain('Produk7');
    });
  });

  // =========================================================================
  // getDashboardStats
  // =========================================================================
  describe('getDashboardStats', () => {
    it('throws HttpException on orders fetch error', async () => {
      // Chain creation order:
      // chain 0 = ordersQuery (from('orders').select().eq() — created BEFORE Promise.all)
      // chain 1 = produk count (from('produk').select())
      // chain 2 = fp_growth_rules (from('fp_growth_rules').select().order())
      // chain 3 = produk_varian (from('produk_varian').select())
      const p = service.getDashboardStats();
      await tick();
      chains[0]._resolve({ data: null, error: { message: 'DB error' } }); // orders — ERROR
      chains[1]._resolve({ count: 5, error: null }); // produk count
      chains[2]._resolve({ data: [], error: null }); // rules
      chains[3]._resolve({ data: [], error: null }); // variants
      await expect(p).rejects.toThrow(HttpException);
    });

    it('returns empty stats when no orders', async () => {
      const p = service.getDashboardStats();
      await tick();
      chains[0]._resolve({ data: [], error: null }); // orders — empty
      chains[1]._resolve({ count: 3, error: null }); // produk count
      chains[2]._resolve({ data: [], error: null }); // rules
      chains[3]._resolve({ data: [], error: null }); // variants

      const result = await p;
      expect(result.success).toBe(true);
      expect(result.totalRevenue).toBe(0);
      expect(result.totalOrders).toBe(0);
      expect(result.totalProducts).toBe(3);
      expect(result.chartData.today).toEqual([]);
    });

    it('computes stats correctly with orders', async () => {
      const now = new Date();
      const orders = [
        {
          id: 'o1', grand_total: 50000, created_at: now.toISOString(),
          order_items: [{ product_name: 'Nastar Classic', price: 25000, qty: 2 }],
        },
        {
          id: 'o2', grand_total: 30000, created_at: now.toISOString(),
          order_items: [{ product_name: 'Sagu Keju', price: 30000, qty: 1 }],
        },
      ];

      const p = service.getDashboardStats();
      await tick();
      chains[0]._resolve({ data: orders, error: null }); // orders
      chains[1]._resolve({ count: 10, error: null }); // produk count
      chains[2]._resolve({ data: [], error: null }); // rules
      chains[3]._resolve({ data: [], error: null }); // variants

      const result = await p;
      expect(result.success).toBe(true);
      expect(result.totalRevenue).toBe(80000);
      expect(result.totalOrders).toBe(2);
      expect(result.totalProducts).toBe(10);
      expect(result.topProducts.length).toBe(2);
    });

    it('applies thisMonth timeframe filter', async () => {
      const p = service.getDashboardStats('thisMonth');
      await tick();
      chains[0]._resolve({ data: [], error: null }); // orders
      chains[1]._resolve({ count: 0, error: null }); // produk count
      chains[2]._resolve({ data: [], error: null }); // rules
      chains[3]._resolve({ data: [], error: null }); // variants

      const result = await p;
      expect(result.success).toBe(true);
      expect(result.totalRevenue).toBe(0);
    });

    it('applies thisYear timeframe filter', async () => {
      const p = service.getDashboardStats('thisYear');
      await tick();
      chains[0]._resolve({ data: [], error: null }); // orders
      chains[1]._resolve({ count: 2, error: null }); // produk count
      chains[2]._resolve({ data: [], error: null }); // rules
      chains[3]._resolve({ data: [], error: null }); // variants

      const result = await p;
      expect(result.success).toBe(true);
      expect(result.totalOrders).toBe(0);
    });

    it('returns existing fpGrowthRules even when filtered orders are empty', async () => {
      const p = service.getDashboardStats('thisMonth');
      await tick();
      chains[0]._resolve({ data: [], error: null }); // orders empty
      chains[1]._resolve({ count: 4, error: null }); // produk count
      chains[2]._resolve({
        data: [{ product_a: 'Nastar Classic', product_b: 'Kastengel Keju', product_c: null, support: 0.2, confidence: 0.7, lift: 1.5 }],
        error: null,
      });
      chains[3]._resolve({
        data: [{ img: '/nastar.jpg', produk: { nama_produk: 'Nastar Classic' } }],
        error: null,
      });

      const result = await p;
      expect(result.totalOrders).toBe(0);
      expect(result.activeRulesCount).toBe(1);
      expect(result.fpGrowthRules).toHaveLength(1);
      expect(result.fpGrowthRules[0].image_a).toBe('/nastar.jpg');
    });

    it('normalizes unknown timeframe values to "all" cache key', async () => {
      const p1 = service.getDashboardStats('bogus-timeframe');
      await tick();
      chains[0]._resolve({ data: [], error: null });
      chains[1]._resolve({ count: 5, error: null });
      chains[2]._resolve({ data: [], error: null });
      chains[3]._resolve({ data: [], error: null });
      const res1 = await p1;

      const chainCountAfterFirst = chains.length;
      // Another invalid timeframe or undefined should hit the same "dash:all" cache entry
      const res2 = await service.getDashboardStats(undefined);
      expect(res2).toEqual(res1);
      expect(chains.length).toBe(chainCountAfterFirst);
    });

    it('paginates delivered orders beyond 1,000 rows', async () => {
      const now = new Date().toISOString();
      const page1 = Array.from({ length: 1000 }, (_, i) => ({
        id: `o${i}`,
        grand_total: 10000,
        created_at: now,
        order_items: [{ product_name: 'Nastar', price: 10000, qty: 1 }],
      }));
      const page2 = [
        { id: 'o1000', grand_total: 25000, created_at: now, order_items: [{ product_name: 'Nastar', price: 25000, qty: 1 }] },
      ];

      const p = service.getDashboardStats();
      await tick();
      // chain 0 = orders page 1, chain 1 = produk count, chain 2 = rules, chain 3 = variants
      chains[0]._resolve({ data: page1, error: null });
      chains[1]._resolve({ count: 1, error: null });
      chains[2]._resolve({ data: [], error: null });
      chains[3]._resolve({ data: [], error: null });
      await tick();
      // chain 4 = orders page 2
      expect(chains[4].range).toHaveBeenCalledWith(1000, 1999);
      chains[4]._resolve({ data: page2, error: null });

      const result = await p;
      expect(result.totalOrders).toBe(1001);
      expect(result.totalRevenue).toBe(1000 * 10000 + 25000);
    });

    it('buckets today, hourly, daily, and thisMonth deterministically in WITA (UTC+8) regardless of server TZ', async () => {
      // Fix "now" to 2026-04-10 02:30:00 WITA (= 2026-04-09 18:30:00 UTC)
      const fixedNowMs = Date.UTC(2026, 3, 9, 18, 30, 0);
      const dateNowSpy = jest.spyOn(Date, 'now').mockReturnValue(fixedNowMs);

      try {
        const orders = [
          // 2026-04-10 01:15 WITA (= 2026-04-09T17:15:00Z) -> TODAY in WITA, hour 01:00, day "10 Apr"
          {
            id: 'wita-today',
            grand_total: 100000,
            created_at: '2026-04-09T17:15:00.000Z',
            order_items: [{ product_name: 'Nastar', price: 100000, qty: 1 }],
          },
          // 2026-04-09 23:59 WITA (= 2026-04-09T15:59:00Z) -> YESTERDAY in WITA, day "9 Apr"
          {
            id: 'wita-yesterday',
            grand_total: 50000,
            created_at: '2026-04-09T15:59:00.000Z',
            order_items: [{ product_name: 'Nastar', price: 50000, qty: 1 }],
          },
          // 2026-04-01 00:30 WITA (= 2026-03-31T16:30:00Z) -> THIS MONTH in WITA, day "1 Apr"
          {
            id: 'wita-month-start',
            grand_total: 75000,
            created_at: '2026-03-31T16:30:00.000Z',
            order_items: [{ product_name: 'Kastengel', price: 75000, qty: 1 }],
          },
        ];

        const p = service.getDashboardStats('thisMonth');
        await tick();
        // Verify DB query used WITA month start (2026-03-31T16:00:00.000Z), NOT UTC (2026-04-01T00:00:00.000Z)
        expect(chains[0].gte).toHaveBeenCalledWith('created_at', '2026-03-31T16:00:00.000Z');
        chains[0]._resolve({ data: orders, error: null });
        chains[1]._resolve({ count: 2, error: null });
        chains[2]._resolve({ data: [], error: null });
        chains[3]._resolve({ data: [], error: null });

        const result = await p;
        // Only wita-today belongs to today (2026-04-10 WITA)
        expect(result.periodStats.today).toEqual({ revenue: 100000, orders: 1 });
        expect(result.chartData.today[1]).toEqual({ name: '01:00', revenue: 100000, orders: 1 });
        // All 3 orders belong to April 2026 in WITA
        expect(result.periodStats.thisMonth).toEqual({ revenue: 225000, orders: 3 });
        expect(result.chartData.thisMonth.map((d) => d.name)).toEqual(['1 Apr', '9 Apr', '10 Apr']);
      } finally {
        dateNowSpy.mockRestore();
      }
    });
  });

  // =========================================================================
  // generateFpGrowthRules
  // =========================================================================
  describe('generateFpGrowthRules', () => {
    it('returns totalRules 0 when no delivered orders', async () => {
      const p = service.generateFpGrowthRules();
      await tick();
      // chain 0 = orders query
      chains[0]._resolve({ data: [], error: null });
      const result = await p;
      expect(result).toMatchObject({ success: true, totalRules: 0, processData: null });
    });

    it('throws when orders query errors', async () => {
      const p = service.generateFpGrowthRules();
      await tick();
      chains[0]._resolve({ data: null, error: { message: 'fail' } });
      await expect(p).rejects.toThrow(HttpException);
    });

    it('inserts new batch FIRST then deletes older batches from DB', async () => {
      const orders = [
        ...Array.from({ length: 8 }, (_, i) => ({
          id: `o${i}`,
          order_items: [
            { product_name: 'Nastar Classic' },
            { product_name: 'Kastengel Keju' },
            ...(i < 5 ? [{ product_name: 'Lidah Kucing' }] : []),
          ],
        })),
        ...Array.from({ length: 4 }, (_, i) => ({
          id: `bg${i}`,
          order_items: [{ product_name: 'Kue Kacang' }],
        })),
      ];

      const p = service.generateFpGrowthRules(0.05, 0.4);
      await tick();
      // chain 0 = orders fetch
      chains[0]._resolve({ data: orders, error: null });
      await tick();
      // chain 1 = fp_growth_rules INSERT new batch FIRST
      expect(chains[1].insert).toHaveBeenCalled();
      chains[1]._resolve({ data: null, error: null });
      await tick();
      // chain 2 = fp_growth_rules DELETE older batches
      expect(chains[2].delete).toHaveBeenCalled();
      expect(chains[2].or).toHaveBeenCalledWith(expect.stringMatching(/^batch_id\.neq\..+,batch_id\.is\.null$/));
      chains[2]._resolve({ data: null, error: null });

      const result = await p;
      expect(result.processData).toBeDefined();
      expect(result.processData!.parameters.totalTransactions).toBe(12);
      expect(result.processData!.step1_allItems.length).toBeGreaterThan(0);
      expect(result.processData!.step2_frequentItems.length).toBeGreaterThan(0);
      expect(result.processData!.step8_rules.length).toBeGreaterThan(0);
    });

    it('clears stale rules when no items pass min support', async () => {
      const orders = Array.from({ length: 3 }, (_, i) => ({
        id: `o${i}`,
        order_items: [{ product_name: `UniqueProduct${i}` }],
      }));

      const p = service.generateFpGrowthRules(0.99, 0.99);
      await tick();
      chains[0]._resolve({ data: orders, error: null });
      await tick();
      // chain 1 = delete stale rules
      expect(chains[1].delete).toHaveBeenCalled();
      chains[1]._resolve({ data: null, error: null });

      const result = await p;
      expect(result).toMatchObject({ success: true, totalRules: 0, processData: null });
    });

    it('does NOT delete live rules when insert fails', async () => {
      const orders = [
        ...Array.from({ length: 8 }, (_, i) => ({
          id: `o${i}`,
          order_items: [
            { product_name: 'Nastar Classic' },
            { product_name: 'Kastengel Keju' },
          ],
        })),
        ...Array.from({ length: 4 }, (_, i) => ({
          id: `bg${i}`,
          order_items: [{ product_name: 'Kue Kacang' }],
        })),
      ];

      const p = service.generateFpGrowthRules(0.05, 0.4);
      await tick();
      chains[0]._resolve({ data: orders, error: null });
      await tick();
      // chain 1 = insert fails -> should throw WITHOUT calling delete
      chains[1]._resolve({ data: null, error: { message: 'insert failed' } });

      await expect(p).rejects.toThrow(HttpException);
      expect(chains).toHaveLength(2);
      expect(chains[1].insert).toHaveBeenCalled();
      expect(chains[1].delete).not.toHaveBeenCalled();
    });

    it('re-throws BadRequestException (400) when baskets exceed 10,000 cap', async () => {
      const makeBatch = (offset: number, size: number) =>
        Array.from({ length: size }, (_, i) => ({
          id: `o${offset + i}`,
          order_items: [{ product_name: 'Nastar Classic' }],
        }));

      const p = service.generateFpGrowthRules(0.05, 0.4);
      // Resolve 10 full pages of 1000 + 11th page with 1 more -> 10,001 baskets
      for (let page = 0; page < 10; page++) {
        await tick();
        chains[page]._resolve({ data: makeBatch(page * 1000, 1000), error: null });
      }
      await tick();
      chains[10]._resolve({ data: makeBatch(10000, 1), error: null });

      await expect(p).rejects.toThrow(BadRequestException);
    });
  });
});
