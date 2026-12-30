import { BadRequestException, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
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

      const [rules2Raw, rules3Raw, reverseRaw] = await Promise.all([
        this.prisma.fpGrowthRule.findMany({
          where: { product_a: { contains: trimmedName } },
          orderBy: { confidence: 'desc' },
          take: 25,
        }),
        this.prisma.fpGrowthRule.findMany({
          where: {
            product_c: { not: null },
            product_a: { contains: trimmedName },
          },
          orderBy: { confidence: 'desc' },
          take: 25,
        }),
        // Aturan kebalikan: produk yang sedang dilihat pernah menjadi consequent (product_b),
        // sehingga antecedent-nya juga layak direkomendasikan.
        this.prisma.fpGrowthRule.findMany({
          where: { product_b: { contains: trimmedName } },
          orderBy: { confidence: 'desc' },
          take: 25,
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

      const reverseRules = reverseRaw
        .map(normalizeRule)
        .filter((r) => Boolean(r.product_b) && r.product_b.trim().toLowerCase() === lowerName)
        .flatMap((r) => {
          const out: Array<typeof r> = [];
          const pushName = (name: string | null | undefined) => {
            const clean = (name || '').trim();
            if (!clean || clean.toLowerCase() === lowerName) return;
            out.push({ ...r, product_a: r.product_b, product_b: clean });
          };
          for (const part of r.product_a.split(',')) pushName(part);
          if (r.product_c) pushName(r.product_c);
          return out;
        });

      const allRules = [...rules2, ...rules3, ...reverseRules];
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
            nama_produk: { contains: n },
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
        .filter(Boolean)
        .slice(0, 6);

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
      type Candidate = {
        rule: (typeof rules)[number];
        targetKey: string;
        targetName: string;
        becauseOf: string;
        allInCart: boolean;
      };
      const candidates: Candidate[] = [];
      for (const r of rules) {
        const targetName = r.product_b.trim();
        const targetKey = targetName.toLowerCase();
        if (!targetKey) continue;
        const antecedents = r.product_a
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const matched = antecedents.filter((a) => cartNameSet.has(a.toLowerCase()));
        if (!cartNameSet.has(targetKey) && matched.length > 0) {
          candidates.push({
            rule: r,
            targetKey,
            targetName,
            becauseOf: matched.join(', '),
            allInCart: matched.length === antecedents.length,
          });
        }
        // Arah sebaliknya: product_b ada di keranjang -> tawarkan antecedent yang belum ada.
        if (cartNameSet.has(targetKey)) {
          for (const a of antecedents) {
            if (cartNameSet.has(a.toLowerCase())) continue;
            candidates.push({
              rule: r,
              targetKey: a.toLowerCase(),
              targetName: a,
              becauseOf: r.product_b,
              allInCart: false,
            });
          }
        }
      }
      if (!candidates.length) return EMPTY_RESULT;

      const bestRuleMap = new Map<string, Candidate>();
      for (const c of candidates) {
        const existing = bestRuleMap.get(c.targetKey);
        if (
          !existing ||
          (c.allInCart && !existing.allInCart) ||
          (c.allInCart === existing.allInCart && c.rule.confidence > existing.rule.confidence)
        ) {
          bestRuleMap.set(c.targetKey, c);
        }
      }

      const uniqueCandidates = Array.from(bestRuleMap.values()).sort((a, b) => {
        if (a.allInCart !== b.allInCart) return a.allInCart ? -1 : 1;
        return b.rule.confidence - a.rule.confidence;
      });

      const recommendedNames = uniqueCandidates.map((c) => c.targetName);
      const produkData = await this.prisma.produk.findMany({
        where: {
          OR: recommendedNames.map((n) => ({
            nama_produk: { contains: n },
          })),
        },
        include: {
          produk_varian: { orderBy: { price: 'asc' } },
        },
      });
      if (!produkData.length) return EMPTY_RESULT;

      const recommendations = uniqueCandidates
        .map((c) => {
          const produk = produkData.find(
            (p) => p.nama_produk.trim().toLowerCase() === c.targetKey,
          );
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
            confidence: c.rule.confidence,
            support: c.rule.support,
            becauseOf: c.becauseOf,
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

  async getDashboardStats(timeframe?: string): Promise<DashboardStats> {
    try {
      const tfRaw = (timeframe || 'all').trim().toLowerCase();
      const tf = tfRaw === 'thismonth' || tfRaw === 'thisyear' ? tfRaw : 'all';
      const cacheKey = `dashboard:${tf}`;
      const cached = this.dashboardCache.get<DashboardStats>(cacheKey);
      if (cached) return cached;

      const nowMs = Date.now();
      const nowWita = getWitaDateParts(nowMs);
      const startOfTodayMs = witaDayStartUtcMs(nowWita.year, nowWita.month, nowWita.day);
      const cutoff7dMs = witaDayStartUtcMs(nowWita.year, nowWita.month, nowWita.day - 6);
      const cutoff30dMs = witaDayStartUtcMs(nowWita.year, nowWita.month, nowWita.day - 29);
      const startOfMonthMs = witaDayStartUtcMs(nowWita.year, nowWita.month, 1);
      const startOfYearMs = witaDayStartUtcMs(nowWita.year, 0, 1);
      const timeframeCutoffMs =
        tf === 'thismonth'
          ? startOfMonthMs
          : tf === 'thisyear'
            ? startOfYearMs
            : Number.NEGATIVE_INFINITY;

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
      let totalOrdersInTimeframe = 0;
      let allRevenue = 0;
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
        const orderMs = new Date(order.created_at).getTime();
        const inTimeframe = Number.isFinite(orderMs)
          ? orderMs >= timeframeCutoffMs
          : timeframeCutoffMs === Number.NEGATIVE_INFINITY;
        allRevenue += revenue;
        if (inTimeframe) {
          totalRevenue += revenue;
          totalOrdersInTimeframe += 1;
        }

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

        if (inTimeframe) {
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
        totalOrders: totalOrdersInTimeframe,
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
          allTime: { revenue: allRevenue, orders: orders.length },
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

  async generateFpGrowthRules(minSupport?: number | null, minConfidence?: number | null) {
    const support = minSupport ?? 0.03;
    const confidence = minConfidence ?? 0.5;
    if (
      !Number.isFinite(support) || support < 0.01 || support > 0.5 ||
      !Number.isFinite(confidence) || confidence < 0.1 || confidence > 1
    ) {
      throw new BadRequestException(
        'Parameter FP-Growth tidak valid: minSupport harus 0.01-0.5 (1%-50%) dan minConfidence harus 0.1-1.0 (10%-100%)',
      );
    }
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

      const fpResult = runFpGrowth(transactions, support, confidence);
      if (!fpResult) {
        throw new BadRequestException('Gagal menghitung aturan FP-Growth dengan parameter tersebut');
      }
      const rules = fpResult.rules ?? [];
      const processData = fpResult.processData ?? null;
      const batchId = `batch-${Date.now()}`;

      // Atomic swap inside a SQLite transaction (SQLite serializes write transactions)
      await this.prisma.$transaction(async (tx) => {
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
