import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { MemoryCache } from '../../common/utils/cache.util';
import { runFpGrowth } from './fp-growth.engine';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const EMPTY_RESULT = { success: true, recommendations: [] as unknown[], source: 'none' };
const WITA_OFFSET_MS = 8 * 60 * 60 * 1000; // Asia/Makassar (UTC+8)
const MAX_FP_GROWTH_ORDERS = 10_000;

function getWitaDateParts(utcMs: number): { year: number; month: number; day: number; hour: number } {
  const shifted = new Date(utcMs + WITA_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
  };
}

function witaDayStartUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day, 0, 0, 0, 0) - WITA_OFFSET_MS;
}

interface PeriodBucket {
  revenue: number;
  orders: number;
}

interface ChartPoint {
  name: string;
  revenue: number;
  orders: number;
}

export interface DashboardStats {
  success: boolean;
  totalRevenue: number;
  totalOrders: number;
  totalProducts: number;
  chartData: {
    today: ChartPoint[];
    last7: ChartPoint[];
    last30: ChartPoint[];
    thisMonth: ChartPoint[];
    thisYear: ChartPoint[];
    allTime: ChartPoint[];
  };
  periodStats: {
    today: PeriodBucket;
    last7: PeriodBucket;
    last30: PeriodBucket;
    thisMonth: PeriodBucket;
    thisYear: PeriodBucket;
    allTime: PeriodBucket;
  };
  topProducts: Array<{ nama: string; terjual: number; harga: string; gambar?: string }>;
  activeRulesCount: number;
  fpGrowthRules: Array<{
    id: string;
    product_a: string;
    product_b: string;
    product_c: string | null;
    support: number;
    confidence: number;
    lift: number;
    image_a?: string;
    image_b?: string;
    image_c?: string | null;
  }>;
}

function emptyPeriod(): PeriodBucket {
  return { revenue: 0, orders: 0 };
}

function filterSortMapDaily(
  map: Map<string, { label: string; revenue: number; orders: number; sortMs: number }>,
  cutoffMs: number,
): ChartPoint[] {
  return Array.from(map.values())
    .filter((item) => item.sortMs >= cutoffMs)
    .sort((a, b) => a.sortMs - b.sortMs)
    .map((item) => ({ name: item.label, revenue: item.revenue, orders: item.orders }));
}

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);
  private readonly recommendationCache = new MemoryCache();
  private readonly dashboardCache = new MemoryCache();

  constructor(private readonly prisma: PrismaService) {}

  async getRecommendations(productName: string) {
    try {
      if (!productName?.trim()) return EMPTY_RESULT;

      const trimmedName = productName.trim();
      const cacheKey = `rec:${trimmedName.toLowerCase()}`;
      const cached = this.recommendationCache.get<typeof EMPTY_RESULT>(cacheKey);
      if (cached) return cached;

      const lowerName = trimmedName.toLowerCase();

      const [rules2Raw, rules3Raw] = await Promise.all([
        this.prisma.fpGrowthRule.findMany({
          where: { product_a: { equals: trimmedName, mode: 'insensitive' } },
          orderBy: { confidence: 'desc' },
          take: 10,
        }),
        this.prisma.fpGrowthRule.findMany({
          where: {
            product_c: { not: null },
            product_a: { contains: trimmedName, mode: 'insensitive' },
          },
          orderBy: { confidence: 'desc' },
          take: 10,
        }),
      ]);

      const normalizeRule = (r: {
        product_a: string;
        product_b: string;
        product_c: string | null;
        support: unknown;
        confidence: unknown;
        lift: number;
      }) => ({
        product_a: r.product_a,
        product_b: r.product_b,
        product_c: r.product_c,
        support: Number(r.support),
        confidence: Number(r.confidence),
        lift: Number(r.lift),
      });

      const rules2 = rules2Raw
        .map(normalizeRule)
        .filter((r) => Boolean(r.product_a) && r.product_a.trim().toLowerCase() === lowerName);

      const rules3 = rules3Raw
        .map(normalizeRule)
        .filter((r) =>
          r.product_a
            .split(',')
            .map((s) => s.trim().toLowerCase())
            .includes(lowerName),
        );

      const allRules = [...rules2, ...rules3];
      if (!allRules.length) return EMPTY_RESULT;

      const bestRuleMap = new Map<string, (typeof allRules)[0]>();
      for (const rule of allRules) {
        const key = rule.product_b.trim().toLowerCase();
        if (key === lowerName) continue;
        const existing = bestRuleMap.get(key);
        if (!existing || rule.confidence > existing.confidence) {
          bestRuleMap.set(key, rule);
        }
      }

      const uniqueRules = Array.from(bestRuleMap.values()).sort((a, b) => b.confidence - a.confidence);
      if (!uniqueRules.length) return EMPTY_RESULT;

      const recommendedNames = uniqueRules.map((r) => r.product_b);
      const produkData = await this.prisma.produk.findMany({
        where: {
          OR: recommendedNames.map((n) => ({
            nama_produk: { equals: n, mode: 'insensitive' as const },
          })),
        },
        include: {
          produk_varian: { orderBy: { price: 'asc' } },
        },
      });
      if (!produkData.length) return EMPTY_RESULT;

      const recommendations = uniqueRules
        .map((rule) => {
          const targetLower = rule.product_b.trim().toLowerCase();
          const produk = produkData.find((p) => p.nama_produk.trim().toLowerCase() === targetLower);
          if (!produk) return null;
          const varian =
            produk.produk_varian.find((v) => v.stok > 0) || produk.produk_varian[0];
          if (!varian || varian.stok <= 0) return null;
          return {
            id: produk.id,
            slug: produk.slug || produk.id,
            name: produk.nama_produk,
            price: Number(varian.price) || 0,
            image: varian.img || '/placeholder.png',
            confidence: rule.confidence,
            support: rule.support,
          };
        })
        .filter(Boolean);

      const result = { success: true, recommendations, source: 'fp-growth' };
      if (recommendations.length > 0) {
        this.recommendationCache.set(cacheKey, result, 120_000);
      }
      return result;
    } catch (err: unknown) {
      this.logger.error('Recommendation Exception:', err instanceof Error ? err.message : 'Internal Server Error');
      return EMPTY_RESULT;
    }
  }

  async getBatchRecommendations(productNames: string[]) {
    try {
      if (!productNames?.length) return EMPTY_RESULT;

      const trimmedNames = productNames.map((n) => n.trim()).filter(Boolean);
      const rawRules = await this.prisma.fpGrowthRule.findMany({
        orderBy: { confidence: 'desc' },
      });
      if (!rawRules.length) return EMPTY_RESULT;

      const rules = rawRules.map((r) => ({
        product_a: r.product_a,
        product_b: r.product_b,
        product_c: r.product_c,
        support: Number(r.support),
        confidence: Number(r.confidence),
        lift: Number(r.lift),
      }));

      const cartNameSet = new Set(trimmedNames.map((n) => n.toLowerCase()));
      const filteredRules = rules.filter((r) => {
        const target = r.product_b.trim().toLowerCase();
        if (cartNameSet.has(target)) return false;
        const antecedents = r.product_a
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        return antecedents.some((a) => cartNameSet.has(a));
      });
      if (!filteredRules.length) return EMPTY_RESULT;

      const bestRuleMap = new Map<string, (typeof filteredRules)[0]>();
      for (const rule of filteredRules) {
        const key = rule.product_b.trim().toLowerCase();
        const ruleAll = rule.product_a
          .split(',')
          .every((s) => cartNameSet.has(s.trim().toLowerCase()));
        const existing = bestRuleMap.get(key);
        if (!existing) {
          bestRuleMap.set(key, rule);
        } else {
          const existingAll = existing.product_a
            .split(',')
            .every((s) => cartNameSet.has(s.trim().toLowerCase()));
          if (
            (ruleAll && !existingAll) ||
            (ruleAll === existingAll && rule.confidence > existing.confidence)
          ) {
            bestRuleMap.set(key, rule);
          }
        }
      }

      const uniqueRules = Array.from(bestRuleMap.values()).sort((a, b) => {
        const aAll = a.product_a.split(',').every((s) => cartNameSet.has(s.trim().toLowerCase())) ? 1 : 0;
        const bAll = b.product_a.split(',').every((s) => cartNameSet.has(s.trim().toLowerCase())) ? 1 : 0;
        if (aAll !== bAll) return bAll - aAll;
        return b.confidence - a.confidence;
      });

      const recommendedNames = uniqueRules.map((r) => r.product_b);
      const produkData = await this.prisma.produk.findMany({
        where: {
          OR: recommendedNames.map((n) => ({
            nama_produk: { equals: n, mode: 'insensitive' as const },
          })),
        },
        include: {
          produk_varian: { orderBy: { price: 'asc' } },
        },
      });
      if (!produkData.length) return EMPTY_RESULT;

      const recommendations = uniqueRules
        .map((rule) => {
          const targetLower = rule.product_b.trim().toLowerCase();
          const produk = produkData.find((p) => p.nama_produk.trim().toLowerCase() === targetLower);
          if (!produk) return null;
          const varian =
            produk.produk_varian.find((v) => v.stok > 0) || produk.produk_varian[0];
          if (!varian || varian.stok <= 0) return null;
          return {
            id: produk.id,
            slug: produk.slug || produk.id,
            name: produk.nama_produk,
            price: Number(varian.price) || 0,
            image: varian.img || '/placeholder.png',
            variantId: varian.id,
            ukuran: varian.ukuran || 'Reguler',
            stok: varian.stok,
            confidence: rule.confidence,
            support: rule.support,
            becauseOf: rule.product_a,
          };
        })
        .filter(Boolean)
        .slice(0, 6);

      return { success: true, recommendations, source: 'fp-growth' };
    } catch (err: unknown) {
      this.logger.error('Batch Recommendation Exception:', err instanceof Error ? err.message : 'Internal Server Error');
      return EMPTY_RESULT;
    }
  }

  async getDashboardStats(_timeframe?: string): Promise<DashboardStats> {
    try {
      const cacheKey = 'dashboard:all';
      const cached = this.dashboardCache.get<DashboardStats>(cacheKey);
      if (cached) return cached;

      const nowMs = Date.now();
      const nowWita = getWitaDateParts(nowMs);
      const startOfTodayMs = witaDayStartUtcMs(nowWita.year, nowWita.month, nowWita.day);
      const cutoff7dMs = witaDayStartUtcMs(nowWita.year, nowWita.month, nowWita.day - 6);
      const cutoff30dMs = witaDayStartUtcMs(nowWita.year, nowWita.month, nowWita.day - 29);
      const startOfMonthMs = witaDayStartUtcMs(nowWita.year, nowWita.month, 1);
      const startOfYearMs = witaDayStartUtcMs(nowWita.year, 0, 1);

      const [orders, totalProducts, rulesRaw, variantsData] = await Promise.all([
        this.prisma.order.findMany({
          where: {
            status: 'delivered',
          },
          select: {
            id: true,
            grand_total: true,
            created_at: true,
            order_items: {
              select: { product_name: true, price: true, qty: true },
            },
          },
          orderBy: { created_at: 'asc' },
        }),
        this.prisma.produk.count(),
        this.prisma.fpGrowthRule.findMany({ orderBy: { confidence: 'desc' } }),
        this.prisma.produkVarian.findMany({
          select: {
            img: true,
            produk: { select: { nama_produk: true } },
          },
        }),
      ]);

      const imageMap = new Map<string, string>();
      for (const variant of variantsData) {
        const productName = variant.produk?.nama_produk;
        if (productName && variant.img) {
          const cleanName = productName.trim().toLowerCase();
          if (!imageMap.has(cleanName)) imageMap.set(cleanName, variant.img);
        }
      }

      const fpGrowthRules = rulesRaw.map((rule) => {
        const antecedents = rule.product_a.split(', ').map((s) => s.trim());
        return {
          id: rule.id,
          product_a: rule.product_a,
          product_b: rule.product_b,
          product_c: rule.product_c,
          support: Number(rule.support),
          confidence: Number(rule.confidence),
          lift: Number(rule.lift),
          image_a: imageMap.get(antecedents[0].toLowerCase()),
          image_b: imageMap.get(rule.product_b.trim().toLowerCase()),
          image_c: antecedents[1] ? imageMap.get(antecedents[1].toLowerCase()) : null,
        };
      });

      if (!orders.length) {
        const emptyStats: DashboardStats = {
          success: true,
          totalRevenue: 0,
          totalOrders: 0,
          totalProducts,
          chartData: { today: [], last7: [], last30: [], thisMonth: [], thisYear: [], allTime: [] },
          periodStats: {
            today: emptyPeriod(),
            last7: emptyPeriod(),
            last30: emptyPeriod(),
            thisMonth: emptyPeriod(),
            thisYear: emptyPeriod(),
            allTime: emptyPeriod(),
          },
          topProducts: [],
          activeRulesCount: fpGrowthRules.length,
          fpGrowthRules,
        };
        this.dashboardCache.set(cacheKey, emptyStats, 30_000);
        return emptyStats;
      }

      let totalRevenue = 0;
      const productCounts = new Map<string, { nama: string; terjual: number; harga: string }>();

      const hourlyMap = new Map<number, PeriodBucket>();
      for (let h = 0; h <= 23; h++) hourlyMap.set(h, emptyPeriod());

      const dailyMap = new Map<string, { label: string; revenue: number; orders: number; sortMs: number }>();
      const monthlyMap = new Map<string, { label: string; revenue: number; orders: number; sortMs: number }>();

      const periodAcc = {
        today: emptyPeriod(),
        last7: emptyPeriod(),
        last30: emptyPeriod(),
        thisMonth: emptyPeriod(),
        thisYear: emptyPeriod(),
      };

      for (const order of orders) {
        const revenue = Number(order.grand_total) || 0;
        totalRevenue += revenue;
        const orderMs = new Date(order.created_at).getTime();

        if (Number.isFinite(orderMs)) {
          const orderWita = getWitaDateParts(orderMs);

          if (orderMs >= startOfTodayMs) {
            periodAcc.today.revenue += revenue;
            periodAcc.today.orders += 1;
            const h = hourlyMap.get(orderWita.hour)!;
            h.revenue += revenue;
            h.orders += 1;
          }
          if (orderMs >= cutoff7dMs) {
            periodAcc.last7.revenue += revenue;
            periodAcc.last7.orders += 1;
          }
          if (orderMs >= cutoff30dMs) {
            periodAcc.last30.revenue += revenue;
            periodAcc.last30.orders += 1;
          }
          if (orderMs >= startOfMonthMs) {
            periodAcc.thisMonth.revenue += revenue;
            periodAcc.thisMonth.orders += 1;
          }
          if (orderMs >= startOfYearMs) {
            periodAcc.thisYear.revenue += revenue;
            periodAcc.thisYear.orders += 1;
          }

          const dayKey = `${orderWita.year}-${String(orderWita.month + 1).padStart(2, '0')}-${String(orderWita.day).padStart(2, '0')}`;
          const dayLabel = `${orderWita.day} ${MONTH_NAMES[orderWita.month]}`;
          const daySortMs = witaDayStartUtcMs(orderWita.year, orderWita.month, orderWita.day);
          if (!dailyMap.has(dayKey)) {
            dailyMap.set(dayKey, { label: dayLabel, revenue: 0, orders: 0, sortMs: daySortMs });
          }
          dailyMap.get(dayKey)!.revenue += revenue;
          dailyMap.get(dayKey)!.orders += 1;

          const monthKey = `${orderWita.year}-${String(orderWita.month + 1).padStart(2, '0')}`;
          const monthLabel = `${MONTH_NAMES[orderWita.month]} ${orderWita.year.toString().slice(-2)}`;
          const monthSortMs = witaDayStartUtcMs(orderWita.year, orderWita.month, 1);
          if (!monthlyMap.has(monthKey)) {
            monthlyMap.set(monthKey, { label: monthLabel, revenue: 0, orders: 0, sortMs: monthSortMs });
          }
          monthlyMap.get(monthKey)!.revenue += revenue;
          monthlyMap.get(monthKey)!.orders += 1;
        }

        for (const item of order.order_items) {
          const formattedPrice = `Rp ${new Intl.NumberFormat('id-ID').format(Number(item.price))}`;
          const existing = productCounts.get(item.product_name);
          if (!existing) {
            productCounts.set(item.product_name, {
              nama: item.product_name,
              terjual: Number(item.qty) || 0,
              harga: formattedPrice,
            });
          } else {
            existing.terjual += Number(item.qty) || 0;
            existing.harga = formattedPrice;
          }
        }
      }

      const chartToday = Array.from(hourlyMap.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([hour, data]) => ({
          name: `${String(hour).padStart(2, '0')}:00`,
          revenue: data.revenue,
          orders: data.orders,
        }));

      const chartThisYear = Array.from(monthlyMap.values())
        .filter((i) => i.sortMs >= startOfYearMs)
        .sort((a, b) => a.sortMs - b.sortMs)
        .map((i) => ({ name: i.label, revenue: i.revenue, orders: i.orders }));

      const chartAllTime = Array.from(monthlyMap.values())
        .sort((a, b) => a.sortMs - b.sortMs)
        .map((i) => ({ name: i.label, revenue: i.revenue, orders: i.orders }));

      const topProducts = Array.from(productCounts.values())
        .sort((a, b) => b.terjual - a.terjual)
        .slice(0, 5)
        .map((p) => ({ ...p, gambar: imageMap.get(p.nama.trim().toLowerCase()) }));

      const statsResult: DashboardStats = {
        success: true,
        totalRevenue,
        totalOrders: orders.length,
        totalProducts,
        chartData: {
          today: chartToday,
          last7: filterSortMapDaily(dailyMap, cutoff7dMs),
          last30: filterSortMapDaily(dailyMap, cutoff30dMs),
          thisMonth: filterSortMapDaily(dailyMap, startOfMonthMs),
          thisYear: chartThisYear,
          allTime: chartAllTime,
        },
        periodStats: {
          ...periodAcc,
          allTime: { revenue: totalRevenue, orders: orders.length },
        },
        topProducts,
        activeRulesCount: fpGrowthRules.length,
        fpGrowthRules,
      };

      this.dashboardCache.set(cacheKey, statsResult, 30_000);
      return statsResult;
    } catch (err: unknown) {
      if (err instanceof HttpException) throw err;
      this.logger.error('Dashboard Exception:', err instanceof Error ? err.message : 'Internal Server Error');
      throw new HttpException('Gagal memuat dashboard analitik', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  async generateFpGrowthRules(minSupport = 0.03, minConfidence = 0.5) {
    try {
      const deliveredOrders = await this.prisma.order.findMany({
        where: { status: 'delivered' },
        select: {
          id: true,
          order_items: { select: { product_name: true } },
        },
        orderBy: { created_at: 'desc' },
        take: MAX_FP_GROWTH_ORDERS,
      });

      const transactions: string[][] = [];
      for (const order of deliveredOrders) {
        const items = Array.from(
          new Set(order.order_items.map((i) => i.product_name.trim()).filter(Boolean)),
        );
        if (items.length > 0) transactions.push(items);
      }

      if (transactions.length === 0) {
        await this.prisma.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('fp_growth_rules_refresh'))`;
          await tx.fpGrowthRule.deleteMany({});
        });
        this.recommendationCache.clear();
        this.dashboardCache.clear();

        return {
          success: true,
          message: 'Belum ada transaksi selesai untuk dianalisis.',
          rulesGenerated: 0,
          totalRules: 0,
          processData: null,
        };
      }

      const fpResult = runFpGrowth(transactions, minSupport, minConfidence);
      const rules = fpResult?.rules ?? [];
      const processData = fpResult?.processData ?? null;
      const batchId = `batch-${Date.now()}`;

      // Atomic swap with PostgreSQL transaction-level advisory lock to prevent concurrent wipe race
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('fp_growth_rules_refresh'))`;
        await tx.fpGrowthRule.deleteMany({});
        if (rules.length > 0) {
          await tx.fpGrowthRule.createMany({
            data: rules.map((r) => ({
              product_a: r.product_a,
              product_b: r.product_b,
              product_c: r.product_c,
              support: r.support,
              confidence: r.confidence,
              lift: r.lift,
              batch_id: batchId,
            })),
          });
        }
      });

      this.recommendationCache.clear();
      this.dashboardCache.clear();

      return {
        success: true,
        message:
          rules.length > 0
            ? `Berhasil menghasilkan ${rules.length} aturan bundling dari ${transactions.length} transaksi.`
            : 'Tidak ditemukan pola bundling yang memenuhi batas support dan confidence.',
        rulesGenerated: rules.length,
        totalRules: rules.length,
        processData,
      };
    } catch (err: unknown) {
      if (err instanceof HttpException) throw err;
      this.logger.error('FP-Growth Exception:', err instanceof Error ? err.message : 'Internal Server Error');
      throw new HttpException('Gagal menjalankan algoritma FP-Growth', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }
}
