import * as crypto from 'node:crypto';
import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { EventsService } from '../../common/events/events.service';
import { restorePromoUsage } from '../../common/utils/promo.util';
import {
  CurrentUserPayload,
  MidtransSnapResponse,
  MidtransWebhookPayload,
  PAYMENT_TERMINAL_STATUSES,
} from '../../types';

function resolveOrderStatus(transactionStatus: string, fraudStatus?: string): string {
  switch (transactionStatus) {
    case 'capture':
      if (fraudStatus === 'accept') return 'paid';
      if (fraudStatus === 'deny') return 'cancelled';
      return 'pending';
    case 'settlement':
      return 'paid';
    case 'cancel':
    case 'deny':
    case 'expire':
      return 'cancelled';
    case 'refund':
    case 'chargeback':
      return 'refunded';
    default:
      return 'pending';
  }
}

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly eventsService: EventsService,
  ) {}

  private isMockMode(): boolean {
    const provider = (this.configService.get<string>('PAYMENT_PROVIDER', 'mock') || 'mock')
      .trim()
      .toLowerCase();
    return provider !== 'midtrans';
  }

  private getServerKey(): string {
    // Tidak ada fallback literal: key wajib berasal dari .env (mock maupun sandbox),
    // supaya signature webhook tidak bisa dipalsukan dengan key yang dikenal publik.
    return this.configService.getOrThrow<string>('MIDTRANS_SERVER_KEY');
  }

  private getSnapBaseUrl(): string {
    const isProd = this.configService.get<string>('MIDTRANS_IS_PRODUCTION') === 'true';
    return isProd
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
  }

  private getCoreBaseUrl(): string {
    const isProd = this.configService.get<string>('MIDTRANS_IS_PRODUCTION') === 'true';
    return isProd ? 'https://api.midtrans.com/v2' : 'https://api.sandbox.midtrans.com/v2';
  }

  /**
   * Batalkan transaksi Midtrans untuk order. Mengembalikan true bila tidak ada lagi
   * transaksi yang bisa dibayar (mode mock, sudah dibatalkan, atau memang belum pernah dibuat).
   * false berarti transaksi masih hidup / tidak dapat dipastikan dibatalkan.
   */
  async cancelMidtransTransaction(orderId: string): Promise<boolean> {
    if (this.isMockMode()) {
      return true;
    }

    const serverKey = this.configService.get<string>('MIDTRANS_SERVER_KEY');
    if (!serverKey) return true;

    let targetMidtransOrderId = orderId;
    try {
      const order = await this.prisma.order.findUnique({
        where: { id: orderId },
        select: { midtrans_order_id: true },
      });
      if (order?.midtrans_order_id) {
        targetMidtransOrderId = order.midtrans_order_id;
      }
    } catch {
      // Fallback to base orderId if lookup fails
    }

    try {
      const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`;
      const res = await fetch(`${this.getCoreBaseUrl()}/${encodeURIComponent(targetMidtransOrderId)}/cancel`, {
        method: 'POST',
        headers: { Authorization: authHeader, Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) return true;
      const text = await res.text().catch(() => '');
      this.logger.warn(
        `Midtrans cancel for ${targetMidtransOrderId} returned ${res.status}: ${text.slice(0, 200)}`,
      );
      // 404 = transaksi belum pernah dibuat (user belum membuka Snap) -> aman.
      if (res.status === 404) return true;

      // 412 = transaksi tidak bisa dibatalkan (bisa karena sudah cancel/expire ATAU sudah settlement).
      // Cek status aktual ke Midtrans agar tidak false-positive lockout saat memang sudah mati.
      if (res.status === 412) {
        const statusRes = await fetch(
          `${this.getCoreBaseUrl()}/${encodeURIComponent(targetMidtransOrderId)}/status`,
          {
            method: 'GET',
            headers: { Authorization: authHeader, Accept: 'application/json' },
            signal: AbortSignal.timeout(10000),
          },
        );
        if (statusRes.ok) {
          const statusJson = (await statusRes.json().catch(() => ({}))) as {
            transaction_status?: string;
          };
          const txStatus = (statusJson.transaction_status || '').trim().toLowerCase();
          if (['cancel', 'expire', 'deny'].includes(txStatus)) {
            return true;
          }
        }
      }

      return false;
    } catch (err) {
      this.logger.warn(`Midtrans cancel failed for ${targetMidtransOrderId}: ${String(err)}`);
      return false;
    }
  }

  async createSnapToken(orderId: string, userId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, user_id: userId },
      include: { order_items: true },
    });

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    if (order.status !== 'pending') {
      throw new BadRequestException(
        `Pesanan dengan status '${order.status}' tidak dapat dibuatkan token pembayaran.`,
      );
    }

    const grossAmount = Math.round(Number(order.grand_total) || 0);
    if (grossAmount <= 0) {
      throw new BadRequestException('Total pembayaran tidak valid');
    }

    if (this.isMockMode()) {
      return {
        token: `mock-snap-${order.id}-${Date.now().toString(36)}`,
        provider: 'mock',
        order_id: order.id,
        invoice_number: order.invoice_number,
        gross_amount: grossAmount,
      };
    }

    const serverKey = this.getServerKey();
    const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`;
    const rawFrontendUrl = this.configService.get<string>('FRONTEND_URL', 'http://localhost:3000');
    const primaryOrigin = rawFrontendUrl.split(',')[0].trim().replace(/\/+$/, '') || 'http://localhost:3000';

    const requestSnap = async (midtransOrderId: string) => {
      const payload = {
        transaction_details: {
          order_id: midtransOrderId,
          gross_amount: grossAmount,
        },
        customer_details: {
          first_name: order.customer_name || 'Pelanggan',
          phone: order.customer_phone || '',
        },
        callbacks: {
          finish: `${primaryOrigin}/order-success?order_id=${order.id}`,
        },
      };

      const res = await fetch(this.getSnapBaseUrl(), {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      });

      const data = (await res.json()) as MidtransSnapResponse;
      return { ok: res.ok, data };
    };

    try {
      let activeMidtransOrderId = order.id;
      let attempt = await requestSnap(activeMidtransOrderId);
      if (!attempt.ok) {
        const errText = (attempt.data.error_messages || []).join(' ').toLowerCase();
        if (errText.includes('already been used') || errText.includes('sudah digunakan')) {
          activeMidtransOrderId = `${order.id}-${Date.now().toString(36)}`;
          attempt = await requestSnap(activeMidtransOrderId);
        }
      }

      if (!attempt.ok || !attempt.data.token) {
        throw new BadGatewayException(
          attempt.data.error_messages?.join(', ') || 'Gagal membuat token Midtrans',
        );
      }

      try {
        await this.prisma.order.updateMany({
          where: { id: order.id, status: 'pending' },
          data: { midtrans_order_id: activeMidtransOrderId },
        });
      } catch (persistErr) {
        this.logger.warn(`Failed persisting midtrans_order_id for ${order.id}: ${String(persistErr)}`);
      }

      return { token: attempt.data.token, provider: 'midtrans' };
    } catch (err) {
      if (err instanceof BadGatewayException) throw err;
      this.logger.error('Midtrans Snap error:', err);
      throw new BadGatewayException('Layanan pembayaran Midtrans sedang tidak tersedia');
    }
  }

  async simulateMockPayment(
    orderId: string,
    targetStatus: 'settlement' | 'pending' | 'expire' | 'cancel' | 'refund',
    paymentType: string | undefined,
    actor: CurrentUserPayload,
  ) {
    if (!this.isMockMode()) {
      throw new ForbiddenException('Endpoint simulasi hanya tersedia saat PAYMENT_PROVIDER=mock');
    }

    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    const isAdminOrOwner = actor.role === 'admin' || actor.role === 'owner';
    if (!isAdminOrOwner && order.user_id !== actor.id) {
      throw new ForbiddenException('Anda tidak memiliki izin mensimulasikan pembayaran pesanan ini');
    }
    if (targetStatus === 'refund' && !isAdminOrOwner) {
      throw new ForbiddenException('Hanya admin/owner yang dapat mensimulasikan refund');
    }

    const currentStatus = (order.status || '').trim().toLowerCase();
    const numericTotal = Number(order.grand_total);
    const roundedTotal = Math.round(numericTotal || 0);

    if (targetStatus === 'refund') {
      if (!['paid', 'shipped', 'cancel_requested'].includes(currentStatus)) {
        throw new BadRequestException(
          `Pesanan dengan status '${currentStatus}' tidak dapat disimulasikan refund.`,
        );
      }
    } else {
      if (currentStatus !== 'pending') {
        throw new BadRequestException(
          `Pesanan dengan status '${currentStatus}' tidak dapat disimulasikan '${targetStatus}'. Finalisasi pesanan terlebih dahulu.`,
        );
      }
      if (!Number.isFinite(numericTotal) || numericTotal <= 0 || roundedTotal <= 0) {
        throw new BadRequestException('Total pembayaran tidak valid');
      }
    }

    const grossAmount = `${roundedTotal}.00`;
    const statusCode = targetStatus === 'settlement' ? '200' : targetStatus === 'pending' ? '201' : '202';
    const serverKey = this.getServerKey();
    const signatureKey = crypto
      .createHash('sha512')
      .update(`${order.id}${statusCode}${grossAmount}${serverKey}`)
      .digest('hex');

    const isVaType = paymentType === 'bca_va' || paymentType === 'bni_va' || paymentType === 'bri_va';
    const resolvedPaymentType =
      targetStatus === 'refund'
        ? order.payment_method || ''
        : isVaType
          ? 'bank_transfer'
          : paymentType || 'qris';

    const payload: MidtransWebhookPayload = {
      order_id: order.id,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: signatureKey,
      transaction_status: targetStatus,
      payment_type: resolvedPaymentType,
      ...(targetStatus !== 'refund' && isVaType
        ? { va_numbers: [{ bank: paymentType.replace('_va', ''), va_number: '88001234567890' }] }
        : {}),
    };

    return this.handleWebhook(payload);
  }

  async handleWebhook(payload: MidtransWebhookPayload) {
    if (!payload || typeof payload !== 'object') {
      throw new BadRequestException('Payload webhook Midtrans tidak lengkap');
    }

    const serverKey = this.getServerKey();
    const {
      order_id: rawOrderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: signatureKey,
      transaction_status: transactionStatus,
      payment_type: paymentType,
      fraud_status: fraudStatus,
      va_numbers: vaNumbers,
    } = payload;

    const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
    if (
      !isNonEmptyString(rawOrderId) ||
      !isNonEmptyString(statusCode) ||
      !isNonEmptyString(grossAmount) ||
      !isNonEmptyString(signatureKey) ||
      !isNonEmptyString(transactionStatus)
    ) {
      throw new BadRequestException('Payload webhook Midtrans tidak lengkap');
    }

    if (rawOrderId.startsWith('payment_notif_test_')) {
      return { success: true, message: 'Test notification received' };
    }

    const parsedGrossAmount = Number(grossAmount);
    if (!Number.isFinite(parsedGrossAmount) || parsedGrossAmount < 0) {
      throw new BadRequestException('Nominal pembayaran tidak valid');
    }

    const expectedSignature = crypto
      .createHash('sha512')
      .update(`${rawOrderId}${statusCode}${grossAmount}${serverKey}`)
      .digest('hex');

    const providedBuf = Buffer.from(signatureKey.trim().toLowerCase(), 'utf8');
    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const sigValid =
      providedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(providedBuf, expectedBuf);

    if (!sigValid) {
      throw new ForbiddenException('Invalid Midtrans signature');
    }

    const uuidMatch = rawOrderId.match(
      /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i,
    );
    const orderId = uuidMatch ? uuidMatch[1] : rawOrderId;

    const existingOrder = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { order_items: true },
    });

    if (!existingOrder) {
      throw new NotFoundException('Order tidak ditemukan');
    }

    const expectedAmount = Math.round(Number(existingOrder.grand_total) || 0);
    const receivedAmount = Math.round(parsedGrossAmount);
    if (expectedAmount !== receivedAmount) {
      throw new ForbiddenException('Nominal pembayaran tidak sesuai dengan total pesanan');
    }

    const currentStatus = (existingOrder.status || 'pending').trim().toLowerCase();
    const normalizedTxStatus = transactionStatus.trim().toLowerCase();
    const safeFraudStatus = typeof fraudStatus === 'string' ? fraudStatus.trim().toLowerCase() : undefined;

    if (currentStatus === 'draft') {
      throw new BadRequestException('Pesanan berstatus draft belum difinalisasi dan tidak dapat memproses pembayaran.');
    }

    const isRefundNotice = ['refund', 'partial_refund', 'chargeback', 'partial_chargeback'].includes(
      normalizedTxStatus,
    );

    // Order terminal (mis. delivered) tetap harus memproses notifikasi refund/chargeback:
    // keduanya normalnya memang datang setelah paket diterima.
    if ((PAYMENT_TERMINAL_STATUSES as readonly string[]).includes(currentStatus) && !isRefundNotice) {
      return { success: true, message: `Order sudah pada status terminal (${currentStatus})`, status: currentStatus };
    }

    if (normalizedTxStatus === 'partial_refund' || normalizedTxStatus === 'partial_chargeback') {
      if (!['paid', 'shipped', 'cancel_requested', 'delivered'].includes(currentStatus)) {
        return {
          success: true,
          message: `Abaikan ${normalizedTxStatus} untuk pesanan berstatus ${currentStatus}`,
          status: currentStatus,
          order_id: orderId,
        };
      }
      this.logger.warn(
        `Notifikasi ${normalizedTxStatus} diterima untuk order ${orderId} (status tetap '${currentStatus}', stok/promo tidak dikembalikan otomatis).`,
      );
      return {
        success: true,
        message: `Notifikasi ${normalizedTxStatus} diterima; status dan stok tidak diubah otomatis.`,
        status: currentStatus,
        order_id: orderId,
        payment_method: existingOrder.payment_method || null,
      };
    }

    const newStatus = resolveOrderStatus(normalizedTxStatus, safeFraudStatus);

    // Abaikan notifikasi cancel/expire dari transaksi Midtrans lama yang sudah digantikan
    // oleh transaksi baru (midtrans_order_id berbeda), agar tidak membatalkan transaksi aktif.
    if (
      existingOrder.midtrans_order_id &&
      rawOrderId !== existingOrder.midtrans_order_id &&
      newStatus === 'cancelled'
    ) {
      return {
        success: true,
        message: 'Webhook pembatalan/kedaluwarsa dari transaksi Midtrans lama diabaikan',
        status: currentStatus,
        order_id: orderId,
      };
    }

    const canProcessRefund =
      ['paid', 'shipped', 'cancel_requested', 'delivered'].includes(currentStatus) ||
      (currentStatus === 'cancelled' && Boolean(existingOrder.payment_method));

    if (newStatus === 'refunded' && !canProcessRefund) {
      return { success: true, message: `Abaikan transisi ${currentStatus} -> ${newStatus}`, status: currentStatus };
    }

    if (['paid', 'shipped', 'cancel_requested'].includes(currentStatus) && newStatus !== 'refunded') {
      return { success: true, message: `Abaikan transisi ${currentStatus} -> ${newStatus}`, status: currentStatus };
    }

    const safePaymentType = typeof paymentType === 'string' ? paymentType.trim() : '';
    const vaBank =
      Array.isArray(vaNumbers) && typeof vaNumbers[0]?.bank === 'string' ? vaNumbers[0].bank.trim() : '';

    let formattedPaymentMethod = existingOrder.payment_method || null;
    if (newStatus !== 'refunded' || !formattedPaymentMethod) {
      if (safePaymentType === 'bank_transfer' && vaBank) {
        formattedPaymentMethod = `${vaBank.toUpperCase()} Virtual Account`;
      } else if (safePaymentType === 'echannel') {
        formattedPaymentMethod = 'Mandiri Bill Payment';
      } else if (safePaymentType) {
        formattedPaymentMethod = safePaymentType;
      }
    }

    // Do NOT auto-restore warehouse stock when transitioning shipped -> refunded (parcel in transit)
    const shouldRestore =
      ((newStatus === 'cancelled' && currentStatus === 'pending') ||
        (newStatus === 'refunded' && ['paid', 'cancel_requested'].includes(currentStatus))) &&
      currentStatus !== newStatus;

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const res = await tx.order.updateMany({
          where: { id: orderId, status: currentStatus },
          data: {
            status: newStatus,
            ...(formattedPaymentMethod ? { payment_method: formattedPaymentMethod } : {}),
          },
        });

        if (res.count > 0 && shouldRestore) {
          for (const item of existingOrder.order_items) {
            if (!item.variant_id) continue;
            await tx.produkVarian.updateMany({
              where: { id: item.variant_id },
              data: { stok: { increment: item.qty } },
            });
          }
          if (existingOrder.promo_code) {
            await restorePromoUsage(tx, existingOrder.promo_code, this.logger);
          }
        }

        return res.count;
      });

      if (updated === 0) {
        const latest = await this.prisma.order.findUnique({
          where: { id: orderId },
          select: { status: true, payment_method: true },
        });
        const actualStatus = (latest?.status || currentStatus).trim().toLowerCase();
        this.logger.warn(
          `Webhook payment race pada order ${orderId}: expected '${currentStatus}', actual '${actualStatus}'`,
        );
        return {
          success: true,
          message: `Status pesanan berubah secara bersamaan (${actualStatus})`,
          status: actualStatus,
          order_id: orderId,
          payment_method: latest?.payment_method ?? existingOrder.payment_method ?? null,
        };
      }

      this.eventsService.emitOrderUpdate(orderId, existingOrder.user_id, newStatus);

      return {
        success: true,
        status: newStatus,
        order_id: orderId,
        payment_method: formattedPaymentMethod,
      };
    } catch (err) {
      this.logger.error(`Webhook DB update failed for order ${orderId}:`, err);
      throw new InternalServerErrorException('Gagal memperbarui status pembayaran');
    }
  }
}
