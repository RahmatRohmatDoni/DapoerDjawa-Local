import * as crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventsService } from '../../common/events/events.service';
import { restorePromoUsage } from '../../common/utils/promo.util';
import { PaymentService } from '../payment/payment.service';
import { ShippingService } from '../shipping/shipping.service';
import { FinalizeOrderDto } from './dto/finalize-order.dto';

const DRAFT_TTL_MINUTES = 30;
const PENDING_TTL_HOURS = 24;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
const TOPLES_DIAMETER = 9;
const BASE_KARDUS_GR = 100;
const BUBBLE_PER_TOPLES_GR = 30;
const STACK_THRESHOLD = 4;
const MAX_LAYERS = 2;
const GAP = 1;
const PADDING = 4;

function normalizeStr(s: string): string {
  return (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

@Injectable()
export class OrdersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OrdersService.name);
  private initialCleanupTimer?: ReturnType<typeof setTimeout>;
  private cleanupTimer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly shippingService: ShippingService,
    private readonly eventsService: EventsService,
    @Optional()
    @Inject(forwardRef(() => PaymentService))
    private readonly paymentService?: PaymentService,
  ) {}

  onModuleInit(): void {
    this.initialCleanupTimer = setTimeout(() => {
      void this.cleanupExpiredDraftOrders();
      void this.cleanupExpiredPendingOrders();
    }, 5000);
    this.initialCleanupTimer.unref?.();

    this.cleanupTimer = setInterval(() => {
      void this.cleanupExpiredDraftOrders();
      void this.cleanupExpiredPendingOrders();
    }, CLEANUP_INTERVAL_MS);
    this.cleanupTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.initialCleanupTimer) clearTimeout(this.initialCleanupTimer);
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
  }

  async cleanupExpiredDraftOrders(): Promise<number> {
    try {
      const cutoff = new Date(Date.now() - DRAFT_TTL_MINUTES * 60 * 1000);
      const expiredDrafts = await this.prisma.order.findMany({
        where: {
          status: 'draft',
          created_at: { lt: cutoff },
        },
        include: { order_items: true },
        take: 50,
      });

      let cleaned = 0;
      for (const draft of expiredDrafts) {
        try {
          const cancelled = await this.prisma.$transaction(async (tx) => {
            const updated = await tx.order.updateMany({
              where: { id: draft.id, status: 'draft' },
              data: { status: 'cancelled' },
            });
            if (updated.count === 0) return false;

            for (const item of draft.order_items) {
              if (!item.variant_id) continue;
              await tx.produkVarian.updateMany({
                where: { id: item.variant_id },
                data: { stok: { increment: item.qty } },
              });
            }

            if (draft.promo_code) {
              await restorePromoUsage(tx, draft.promo_code, this.logger);
            }
            return true;
          });

          if (cancelled) {
            cleaned++;
            this.eventsService.emitOrderUpdate(draft.id, draft.user_id, 'cancelled');
          }
        } catch (err) {
          this.logger.error(`Gagal membersihkan draft order ${draft.id}:`, err);
        }
      }

      if (cleaned > 0) {
        this.logger.log(`Draft cleanup: membatalkan ${cleaned} draft order kedaluwarsa.`);
      }
      return cleaned;
    } catch (err) {
      this.logger.warn(`Draft cleanup dilewati sementara: ${err instanceof Error ? err.message : String(err)}`);
      return 0;
    }
  }

  async cleanupExpiredPendingOrders(): Promise<number> {
    try {
      const cutoff = new Date(Date.now() - PENDING_TTL_HOURS * 60 * 60 * 1000);
      const expiredPending = await this.prisma.order.findMany({
        where: {
          status: 'pending',
          created_at: { lt: cutoff },
        },
        include: { order_items: true },
        take: 50,
      });

      let cleaned = 0;
      for (const pending of expiredPending) {
        try {
          if (this.paymentService) {
            const closed = await this.paymentService.cancelMidtransTransaction(pending.id);
            if (!closed) continue;
          }

          const cancelled = await this.prisma.$transaction(async (tx) => {
            const updated = await tx.order.updateMany({
              where: { id: pending.id, status: 'pending' },
              data: { status: 'cancelled' },
            });
            if (updated.count === 0) return false;

            for (const item of pending.order_items) {
              if (!item.variant_id) continue;
              await tx.produkVarian.updateMany({
                where: { id: item.variant_id },
                data: { stok: { increment: item.qty } },
              });
            }

            if (pending.promo_code) {
              await restorePromoUsage(tx, pending.promo_code, this.logger);
            }
            return true;
          });

          if (cancelled) {
            cleaned++;
            this.eventsService.emitOrderUpdate(pending.id, pending.user_id, 'cancelled');
          }
        } catch (err) {
          this.logger.error(`Gagal membersihkan pending order ${pending.id}:`, err);
        }
      }

      if (cleaned > 0) {
        this.logger.log(`Pending cleanup: membatalkan ${cleaned} pending order kedaluwarsa (> ${PENDING_TTL_HOURS} jam).`);
      }
      return cleaned;
    } catch (err) {
      this.logger.warn(`Pending cleanup dilewati sementara: ${err instanceof Error ? err.message : String(err)}`);
      return 0;
    }
  }

  async getUserOrders(userId: string) {
    const orders = await this.prisma.order.findMany({
      where: { user_id: userId },
      include: {
        order_items: {
          include: {
            produk_varian: { select: { img: true } },
          },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    return {
      success: true,
      data: orders.map((o) => ({
        ...o,
        subtotal: Number(o.subtotal),
        discount: Number(o.discount ?? 0),
        shipping_cost: Number(o.shipping_cost ?? 0),
        grand_total: Number(o.grand_total),
        order_items: o.order_items.map((it) => ({
          ...it,
          price: Number(it.price),
        })),
      })),
    };
  }

  async getUserOrderById(orderId: string, userId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, user_id: userId },
      include: {
        order_items: {
          include: {
            produk_varian: {
              select: { berat: true, tinggi: true, diameter: true, img: true },
            },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    return {
      success: true,
      data: {
        ...order,
        subtotal: Number(order.subtotal),
        discount: Number(order.discount ?? 0),
        shipping_cost: Number(order.shipping_cost ?? 0),
        grand_total: Number(order.grand_total),
        order_items: order.order_items.map((it) => ({
          ...it,
          price: Number(it.price),
          produk_varian: it.produk_varian
            ? {
                berat: it.produk_varian.berat,
                tinggi: it.produk_varian.tinggi != null ? Number(it.produk_varian.tinggi) : 7,
                diameter: it.produk_varian.diameter != null ? Number(it.produk_varian.diameter) : 9,
                img: it.produk_varian.img,
              }
            : null,
        })),
      },
    };
  }

  async validatePromo(code: string, subtotal: number) {
    const cleanCode = (code || '').trim().toUpperCase();
    if (!cleanCode || cleanCode.length > 50) {
      throw new BadRequestException('Kode promo tidak valid');
    }
    if (!Number.isFinite(subtotal) || subtotal <= 0) {
      throw new BadRequestException('Subtotal pesanan tidak valid');
    }

    const promo = await this.prisma.promoCode.findUnique({ where: { code: cleanCode } });
    if (!promo || !promo.is_active) {
      throw new BadRequestException('Kode promo tidak ditemukan atau tidak aktif');
    }

    const now = new Date();
    if (promo.start_date && now < promo.start_date) {
      throw new BadRequestException('Kode promo belum berlaku');
    }
    if (promo.end_date && now > promo.end_date) {
      throw new BadRequestException('Kode promo sudah kedaluwarsa');
    }
    if (promo.usage_limit !== null && promo.used_count >= promo.usage_limit) {
      throw new BadRequestException('Kuota kode promo sudah habis');
    }

    const minOrder = Number(promo.min_order_value ?? 0);
    if (subtotal < minOrder) {
      throw new BadRequestException(
        `Minimal belanja Rp ${new Intl.NumberFormat('id-ID').format(minOrder)} untuk menggunakan kode promo ini`,
      );
    }

    const discountValue = Number(promo.discount_value);
    let discountAmount = 0;
    if (promo.discount_type === 'nominal') {
      discountAmount = discountValue;
    } else {
      discountAmount = Math.round((subtotal * discountValue) / 100);
      if (promo.max_discount !== null) {
        discountAmount = Math.min(discountAmount, Number(promo.max_discount));
      }
    }
    discountAmount = Math.max(0, Math.min(Math.round(discountAmount), Math.round(subtotal)));

    return {
      success: true,
      valid: true,
      code: promo.code,
      discount_type: promo.discount_type,
      discount_value: discountValue,
      max_discount: promo.max_discount != null ? Number(promo.max_discount) : null,
      min_order_value: minOrder,
      discount_amount: discountAmount,
    };
  }

  async checkout(userId: string, promoCode?: string) {
    const cleanPromo = promoCode ? promoCode.trim().toUpperCase() : null;

    const createdOrder = await this.prisma.$transaction(async (tx) => {
      const cartItems = await tx.cartItem.findMany({
        where: { user_id: userId },
        include: {
          produk_varian: {
            include: { produk: true },
          },
        },
        orderBy: { created_at: 'asc' },
      });

      if (!cartItems.length) {
        throw new BadRequestException('Keranjang belanja Anda kosong');
      }

      // Sort by variant_id before stock updates to prevent lock-order deadlocks
      const sortedCartItems = [...cartItems].sort((a, b) =>
        (a.variant_id ?? a.produk_varian.id).localeCompare(b.variant_id ?? b.produk_varian.id),
      );

      // Reserve stock atomically inside the same SQLite transaction
      let subtotal = 0;
      const orderItemsPayload: Array<{
        variant_id: string;
        product_name: string;
        ukuran: string;
        product_image: string | null;
        price: number;
        qty: number;
      }> = [];

      for (const item of sortedCartItems) {
        const qty = Math.max(1, Math.floor(Number(item.qty) || 1));
        const variant = item.produk_varian;
        const reserved = await tx.produkVarian.updateMany({
          where: { id: variant.id, stok: { gte: qty } },
          data: { stok: { decrement: qty } },
        });
        if (reserved.count === 0) {
          throw new BadRequestException(
            `Stok ${variant.produk.nama_produk} (${variant.ukuran}) tidak mencukupi.`,
          );
        }

        const price = Number(variant.price) || 0;
        subtotal += price * qty;
        orderItemsPayload.push({
          variant_id: variant.id,
          product_name: variant.produk.nama_produk,
          ukuran: variant.ukuran,
          product_image: variant.img || null,
          price,
          qty,
        });
      }

      subtotal = Math.round(subtotal);

      let discount = 0;
      let appliedPromoCode: string | null = null;

      if (cleanPromo) {
        const promo = await tx.promoCode.findUnique({ where: { code: cleanPromo } });
        const now = new Date();
        if (!promo || !promo.is_active) {
          throw new BadRequestException('Kode promo tidak ditemukan atau tidak aktif');
        }
        if (promo.start_date && now < promo.start_date) {
          throw new BadRequestException('Kode promo belum berlaku');
        }
        if (promo.end_date && now > promo.end_date) {
          throw new BadRequestException('Kode promo sudah kedaluwarsa');
        }
        const minOrder = Number(promo.min_order_value ?? 0);
        if (subtotal < minOrder) {
          throw new BadRequestException(
            `Minimal belanja Rp ${new Intl.NumberFormat('id-ID').format(minOrder)} untuk promo ini`,
          );
        }

        // Atomic promo usage claim respecting is_active and usage_limit
        const claimed = await tx.promoCode.updateMany({
          where: {
            id: promo.id,
            is_active: true,
            ...(promo.usage_limit !== null ? { used_count: { lt: promo.usage_limit } } : {}),
          },
          data: { used_count: { increment: 1 } },
        });
        if (claimed.count !== 1) {
          throw new BadRequestException(
            promo.usage_limit !== null
              ? 'Kuota kode promo sudah habis'
              : 'Kode promo tidak ditemukan atau tidak aktif',
          );
        }

        const dv = Number(promo.discount_value);
        if (promo.discount_type === 'nominal') {
          discount = dv;
        } else {
          discount = Math.round((subtotal * dv) / 100);
          if (promo.max_discount !== null) {
            discount = Math.min(discount, Number(promo.max_discount));
          }
        }
        discount = Math.max(0, Math.min(Math.round(discount), subtotal));
        appliedPromoCode = promo.code;
      }

      const invoiceNumber = `INV-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const grandTotal = Math.max(0, subtotal - discount);

      const order = await tx.order.create({
        data: {
          invoice_number: invoiceNumber,
          user_id: userId,
          status: 'draft',
          subtotal,
          discount,
          shipping_cost: 0,
          grand_total: grandTotal,
          promo_code: appliedPromoCode,
          order_items: {
            create: orderItemsPayload,
          },
        },
      });

      // Only delete exact cart item IDs that were read into this order and verify count
      const deleted = await tx.cartItem.deleteMany({
        where: {
          id: { in: sortedCartItems.map((c) => c.id) },
          user_id: userId,
        },
      });
      if (deleted.count !== sortedCartItems.length) {
        throw new ConflictException('Keranjang berubah saat checkout, silakan coba lagi.');
      }

      return order;
    });

    this.eventsService.emitOrderUpdate(createdOrder.id, userId, 'draft');

    return {
      success: true,
      order_id: createdOrder.id,
      invoice_number: createdOrder.invoice_number,
      subtotal: Number(createdOrder.subtotal),
      discount: Number(createdOrder.discount ?? 0),
      grand_total: Number(createdOrder.grand_total),
    };
  }

  async finalizeOrder(orderId: string, userId: string, payload: FinalizeOrderDto) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, user_id: userId },
      include: {
        order_items: {
          include: { produk_varian: true },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    const currentStatus = (order.status || 'draft').trim().toLowerCase();
    if (!['draft', 'pending'].includes(currentStatus)) {
      throw new BadRequestException(`Pesanan dengan status '${currentStatus}' tidak dapat difinalisasi lagi.`);
    }

    const customerName = payload.customerName.trim();
    const customerPhone = payload.customerPhone.trim();
    const shippingAddress = payload.shippingAddress.trim();
    const shippingCity = payload.shippingCity.trim();
    const shippingPostalCode = payload.shippingPostalCode.trim();
    const clientCourier = payload.shippingCourier.trim();
    const clientCost = Number(payload.shippingCost);
    const destinationAreaId = payload.shippingAreaId.trim();

    if (!customerName || !shippingAddress || !shippingCity) {
      throw new BadRequestException('Nama, alamat, dan kota pengiriman wajib diisi');
    }
    const normalizedClient = normalizeStr(clientCourier);
    if (!clientCourier || !normalizedClient) {
      throw new BadRequestException('Kurir pengiriman wajib dipilih');
    }
    if (!Number.isFinite(clientCost) || clientCost < 0) {
      throw new BadRequestException('Biaya pengiriman tidak valid');
    }
    if (!destinationAreaId) throw new BadRequestException('Area tujuan pengiriman wajib dipilih');

    let baseWeight = 0;
    let maxTinggi = 0;
    let maxDiameter = 0;
    let totalToples = 0;

    for (const item of order.order_items) {
      const variant = item.produk_varian;
      const berat = Number(variant?.berat) || 340;
      const tinggi = Number(variant?.tinggi) || 7;
      const rawDiameter = Number(variant?.diameter);
      const diameter = Number.isFinite(rawDiameter) && rawDiameter > 0 ? rawDiameter : TOPLES_DIAMETER;
      const qty = Math.max(1, Number(item.qty) || 1);
      baseWeight += berat * qty;
      maxTinggi = Math.max(maxTinggi, tinggi);
      maxDiameter = Math.max(maxDiameter, diameter);
      totalToples += qty;
    }

    if (!totalToples) {
      totalToples = 1;
      baseWeight = 340;
      maxTinggi = 7;
      maxDiameter = TOPLES_DIAMETER;
    }

    const layers = totalToples <= STACK_THRESHOLD ? 1 : Math.min(MAX_LAYERS, 2);
    const toplesPerLayer = Math.ceil(totalToples / layers);
    const cols = Math.ceil(Math.sqrt(toplesPerLayer));
    const rows = Math.ceil(toplesPerLayer / cols);
    const effectiveDiameter = maxDiameter > 0 ? maxDiameter : TOPLES_DIAMETER;
    const cellSize = effectiveDiameter + GAP;

    const totalWeight = Math.ceil(baseWeight + BASE_KARDUS_GR + BUBBLE_PER_TOPLES_GR * totalToples);
    const totalLength = Math.ceil(cols * cellSize + PADDING);
    const totalWidth = Math.ceil(rows * cellSize + PADDING);
    const totalHeight = Math.ceil(maxTinggi * layers + PADDING);

    const subtotal = Number(order.subtotal || 0);
    const discount = Number(order.discount || 0);
    const itemValue = Math.max(0, subtotal - discount);

    const ratesResult = await this.shippingService.getRates(
      destinationAreaId,
      totalWeight,
      totalLength,
      totalWidth,
      totalHeight,
      itemValue,
    );

    if (!ratesResult.data || ratesResult.data.length === 0) {
      throw new BadRequestException('Tidak ada layanan kurir tersedia untuk wilayah tujuan ini');
    }

    const matchedRate = ratesResult.data.find(
      (r) =>
        normalizeStr(r.id) === normalizedClient ||
        normalizeStr(r.name) === normalizedClient ||
        normalizeStr(`${r.code}${r.name}`) === normalizedClient,
    );

    if (!matchedRate) {
      throw new BadRequestException('Kurir yang dipilih tidak ditemukan pada daftar tarif resmi');
    }

    if (Math.abs(matchedRate.cost - clientCost) > 1) {
      throw new BadRequestException(
        `SHIPPING COST MISMATCH: tarif terverifikasi Rp ${matchedRate.cost} berbeda dari Rp ${clientCost}`,
      );
    }

    const verifiedCost = matchedRate.cost;
    const prevGrandTotal = Math.round(Number(order.grand_total || 0));
    const newGrandTotal = Math.max(0, Math.round(subtotal - discount + verifiedCost));

    // Kalau order sudah pending dan total berubah, transaksi Midtrans lama harus
    // benar-benar ditutup dulu; kalau tidak bisa, tolak perubahan agar pembayaran
    // tidak masuk dengan nominal lama lalu ditolak webhook.
    if (currentStatus === 'pending' && prevGrandTotal !== newGrandTotal && this.paymentService) {
      const oldTxClosed = await this.paymentService.cancelMidtransTransaction(orderId);
      if (!oldTxClosed) {
        throw new ConflictException(
          'Pembayaran pesanan ini masih diproses. Selesaikan pembayaran sebelumnya atau coba lagi beberapa saat.',
        );
      }
    }

    // Pesanan gratis (total 0, mis. promo 100%): tidak ada yang bisa dibayar lewat
    // Midtrans, jadi langsung tandai paid supaya tidak nyangkut di pending selamanya.
    const isFreeOrder = newGrandTotal === 0;

    const updated = await this.prisma.order.updateMany({
      where: {
        id: orderId,
        user_id: userId,
        status: currentStatus,
        ...(currentStatus === 'pending' ? { grand_total: order.grand_total } : {}),
      },
      data: {
        status: isFreeOrder ? 'paid' : 'pending',
        ...(isFreeOrder ? { payment_method: 'Promo (Gratis)' } : {}),
        customer_name: customerName,
        customer_phone: customerPhone,
        shipping_address: shippingAddress,
        shipping_city: shippingCity,
        shipping_postal_code: shippingPostalCode,
        shipping_courier: matchedRate.name,
        shipping_cost: verifiedCost,
        shipping_area_id: destinationAreaId,
        customer_note: payload.customerNote?.trim() || null,
        total_weight: totalWeight,
        total_length: totalLength,
        total_width: totalWidth,
        total_height: totalHeight,
        grand_total: newGrandTotal,
      },
    });

    if (updated.count === 0) {
      throw new ConflictException('Status pesanan berubah secara bersamaan, silakan muat ulang.');
    }

    // Best-effort profile sync: hanya isi field yang masih kosong, jangan
    // menimpa identitas pembeli dengan data penerima (mis. kirim ke orang lain).
    try {
      const currentUser = await this.prisma.user.findUnique({
        where: { id_user: userId },
        select: { nama_user: true, no_hp: true, alamat: true },
      });
      if (currentUser) {
        const profileUpdate: { nama_user?: string; no_hp?: string; alamat?: string } = {};
        if (!currentUser.nama_user || !currentUser.nama_user.trim()) profileUpdate.nama_user = customerName;
        if (!currentUser.no_hp || !currentUser.no_hp.trim()) profileUpdate.no_hp = customerPhone;
        if (!currentUser.alamat || !currentUser.alamat.trim()) profileUpdate.alamat = shippingAddress;
        if (Object.keys(profileUpdate).length > 0) {
          await this.prisma.user.update({
            where: { id_user: userId },
            data: profileUpdate,
          });
        }
      }
    } catch {
      // ignore profile sync failure
    }

    this.eventsService.emitOrderUpdate(orderId, userId, isFreeOrder ? 'paid' : 'pending');

    return {
      success: true,
      order_id: orderId,
      status: isFreeOrder ? 'paid' : 'pending',
      shipping_courier: matchedRate.name,
      shipping_cost: verifiedCost,
      grand_total: newGrandTotal,
    };
  }

  async cancelOrder(orderId: string, userId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, user_id: userId },
      include: { order_items: true },
    });

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    const currentStatus = (order.status || 'draft').trim().toLowerCase();

    if (currentStatus === 'paid') {
      const updated = await this.prisma.order.updateMany({
        where: { id: orderId, user_id: userId, status: 'paid' },
        data: { status: 'cancel_requested' },
      });
      if (updated.count === 0) {
        throw new ConflictException('Status pesanan berubah, silakan muat ulang.');
      }
      this.eventsService.emitOrderUpdate(orderId, userId, 'cancel_requested');
      return {
        success: true,
        status: 'cancel_requested',
        message: 'Pengajuan pembatalan dikirim dan menunggu persetujuan admin.',
      };
    }

    if (!['draft', 'pending'].includes(currentStatus)) {
      throw new BadRequestException(
        `Pesanan dengan status '${currentStatus}' tidak dapat dibatalkan.`,
      );
    }

    if (currentStatus === 'pending' && this.paymentService) {
      const closed = await this.paymentService.cancelMidtransTransaction(orderId);
      if (!closed) {
        throw new ConflictException(
          'Pembayaran pesanan ini sedang diproses atau sudah berhasil. Silakan muat ulang status pesanan.',
        );
      }
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        const updated = await tx.order.updateMany({
          where: { id: orderId, user_id: userId, status: currentStatus },
          data: { status: 'cancelled' },
        });
        if (updated.count === 0) {
          throw new ConflictException('Status pesanan berubah, silakan muat ulang.');
        }

        for (const item of order.order_items) {
          if (!item.variant_id) continue;
          await tx.produkVarian.updateMany({
            where: { id: item.variant_id },
            data: { stok: { increment: item.qty } },
          });
        }

        if (order.promo_code) {
          await restorePromoUsage(tx, order.promo_code, this.logger);
        }
      });
    } catch (err) {
      if (err instanceof ConflictException) throw err;
      this.logger.error(`Cancel order ${orderId} failed:`, err);
      throw new InternalServerErrorException('Gagal membatalkan pesanan');
    }

    this.eventsService.emitOrderUpdate(orderId, userId, 'cancelled');

    return {
      success: true,
      status: 'cancelled',
      message: 'Pesanan berhasil dibatalkan.',
    };
  }
}
