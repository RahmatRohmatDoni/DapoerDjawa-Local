import * as crypto from 'node:crypto';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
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
  BITESHIP_TERMINAL_STATUSES,
  BiteshipTrackingResponse,
  BiteshipWebhookPayload,
  CurrentUserPayload,
} from '../../types';
import { AuditService } from '../audit/audit.service';
import { getCourierCompany, getCourierType } from './courier.config';

const STATUS_MAP: Record<string, string> = {
  confirmed: 'shipped',
  allocated: 'shipped',
  picking_up: 'shipped',
  picked: 'shipped',
  dropping_off: 'shipped',
  on_hold: 'shipped',
  in_transit: 'shipped',
  delivered: 'delivered',
  cancelled: 'cancelled',
  rejected: 'cancelled',
  // Paket sedang dikembalikan ke toko: belum sampai, jadi JANGAN dianggap 'returned'
  // (yang bersifat terminal + mengembalikan stok). Baru 'returned' yang final.
  return_in_transit: 'shipped',
  returned: 'returned',
};

const MOCK_STATUS_NOTES: Record<string, string> = {
  confirmed: 'Pesanan pengiriman dibuat secara lokal (Mock Logistics)',
  picking_up: 'Kurir sedang menuju lokasi toko DapoerDjawa Balikpapan untuk penjemputan',
  picked: 'Paket telah dijemput kurir dan diproses di gerai asal Balikpapan',
  in_transit: 'Paket dalam perjalanan menuju kota tujuan',
  dropping_off: 'Kurir sedang mengantar paket ke alamat penerima',
  delivered: 'Paket telah diterima oleh penerima',
  returned: 'Paket dikembalikan ke pengirim',
};

const CLAIM_STALE_MS = 5 * 60 * 1000;

@Injectable()
export class BiteshipService {
  private readonly logger = new Logger(BiteshipService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly eventsService: EventsService,
  ) {}

  private isMockMode(): boolean {
    const provider = (this.configService.get<string>('SHIPPING_PROVIDER', 'mock') || 'mock')
      .trim()
      .toLowerCase();
    return provider !== 'biteship';
  }

  async createOrder(orderId: string, actor: CurrentUserPayload) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { order_items: true },
    });

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    if ((order.status || '').trim().toLowerCase() !== 'paid') {
      throw new BadRequestException(
        `Hanya pesanan berstatus 'paid' yang dapat diatur pengirimannya (status saat ini: '${order.status}').`,
      );
    }

    if (order.biteship_order_id) {
      throw new ConflictException('Pengiriman untuk pesanan ini sudah dibuat sebelumnya.');
    }

    if (!order.customer_name || !order.customer_phone || !order.shipping_address || !order.shipping_courier) {
      throw new BadRequestException('Data alamat atau kurir pengiriman pesanan belum lengkap.');
    }

    const courierCompany = getCourierCompany(order.shipping_courier);
    const courierType = getCourierType(order.shipping_courier);
    if (!courierCompany || !courierType) {
      throw new BadRequestException(`Kurir '${order.shipping_courier}' tidak dikenali.`);
    }

    // Atomic 2-phase shipment claim (no DB transaction held during external HTTP call)
    const staleCutoff = new Date(Date.now() - CLAIM_STALE_MS);
    const claim = await this.prisma.order.updateMany({
      where: {
        id: orderId,
        status: 'paid',
        biteship_order_id: null,
        OR: [
          { shipment_requested_at: null },
          { shipment_requested_at: { lt: staleCutoff } },
        ],
      },
      data: { shipment_requested_at: new Date() },
    });

    if (claim.count === 0) {
      throw new ConflictException('Permintaan pengiriman untuk pesanan ini sedang diproses.');
    }

    const releaseClaim = async () => {
      await this.prisma.order
        .updateMany({
          where: { id: orderId, biteship_order_id: null },
          data: { shipment_requested_at: null },
        })
        .catch(() => undefined);
    };

    let biteshipOrderId: string;
    let trackingNumber: string;

    if (this.isMockMode()) {
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
      biteshipOrderId = `MOCK-BS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      trackingNumber = `${courierCompany.toUpperCase()}${dateStr}${rand}`;
    } else {
      const apiKey = this.configService.getOrThrow<string>('BITESHIP_API_KEY');
      const originAreaId = this.configService.getOrThrow<string>('BITESHIP_ORIGIN_AREA_ID');
      const originAddress = this.configService.get<string>(
        'BITESHIP_ORIGIN_ADDRESS',
        'Perum BDS 2, Balikpapan',
      );
      const originPhone = this.configService.get<string>('BITESHIP_ORIGIN_PHONE', '0895383270632');
      const originEmail = this.configService.get<string>(
        'BITESHIP_ORIGIN_EMAIL',
        'ownerdapoerdjawa@gmail.com',
      );

      const itemValue = Math.max(
        0,
        Math.round(Number(order.grand_total || 0) - Number(order.shipping_cost || 0)),
      );

      const payload = {
        origin_contact_name: 'DapoerDjawa',
        origin_contact_phone: originPhone,
        origin_contact_email: originEmail,
        origin_address: originAddress,
        origin_area_id: originAreaId,
        destination_contact_name: order.customer_name,
        destination_contact_phone: order.customer_phone,
        destination_address: order.shipping_address,
        destination_postal_code: Number(order.shipping_postal_code) || undefined,
        destination_area_id: order.shipping_area_id || undefined,
        reference_id: order.invoice_number,
        courier_company: courierCompany,
        courier_type: courierType,
        delivery_type: 'now',
        order_note: order.customer_note || '',
        items: [
          {
            name: `Paket Kue Kering (${order.invoice_number})`,
            description: 'Kue Kering Homemade DapoerDjawa',
            category: 'food_and_drink',
            value: itemValue,
            weight: order.total_weight || 340,
            length: order.total_length || 19,
            width: order.total_width || 19,
            height: order.total_height || 10,
            quantity: 1,
          },
        ],
      };

      try {
        const res = await fetch('https://api.biteship.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(20000),
        });
        const result = (await res.json()) as {
          id?: string;
          courier?: { waybill_id?: string };
          error?: string;
        };

        if (!res.ok || !result.id) {
          await releaseClaim();
          throw new BadGatewayException(result.error || 'Gagal membuat pengiriman di Biteship');
        }

        biteshipOrderId = result.id;
        trackingNumber = result.courier?.waybill_id || '';
      } catch (err) {
        await releaseClaim();
        if (err instanceof BadGatewayException) throw err;
        this.logger.error('Biteship createOrder network error:', err);
        throw new BadGatewayException('Tidak dapat menghubungi layanan Biteship');
      }
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        const updated = await tx.order.updateMany({
          where: { id: orderId, status: 'paid' },
          data: {
            biteship_order_id: biteshipOrderId,
            tracking_number: trackingNumber || null,
            shipment_requested_at: new Date(),
            status: 'shipped',
          },
        });
        if (updated.count === 0) {
          throw new ConflictException('Status pesanan berubah sebelum pengiriman tersimpan.');
        }

        if (this.isMockMode()) {
          await tx.shipmentEvent.create({
            data: {
              order_id: orderId,
              tracking_number: trackingNumber,
              status: 'confirmed',
              note: `${MOCK_STATUS_NOTES.confirmed} (${order.shipping_courier})`,
            },
          });
        }
      });
    } catch (err) {
      // Kalau order Biteship sudah terlanjur dibuat, simpan id-nya supaya percobaan
      // berikutnya tidak membuat pengiriman kedua untuk pesanan yang sama.
      if (biteshipOrderId!) {
        await this.prisma.order
          .updateMany({
            where: { id: orderId, biteship_order_id: null },
            data: {
              biteship_order_id: biteshipOrderId!,
              tracking_number: trackingNumber! || null,
              shipment_requested_at: new Date(),
            },
          })
          .catch(() => undefined);
      } else {
        await releaseClaim();
      }
      this.logger.error(`Failed saving shipment ${biteshipOrderId} for order ${orderId}:`, err);
      if (err instanceof ConflictException) throw err;
      throw new InternalServerErrorException('Gagal menyimpan data pengiriman');
    }

    this.eventsService.emitOrderUpdate(orderId, order.user_id, 'shipped');

    await this.auditService.log({
      userId: actor.id,
      userEmail: actor.email,
      userRole: actor.role,
      action: 'create_shipment',
      entityType: 'order',
      entityId: orderId,
      details: {
        invoice_number: order.invoice_number,
        biteship_order_id: biteshipOrderId,
        tracking_number: trackingNumber,
        courier: order.shipping_courier,
        mode: this.isMockMode() ? 'mock' : 'biteship',
      },
    });

    return {
      success: true,
      biteship_order_id: biteshipOrderId,
      tracking_number: trackingNumber,
      status: 'shipped',
    };
  }

  async trackPackage(
    resi: string,
    courier: string | undefined,
    actor: CurrentUserPayload,
  ): Promise<BiteshipTrackingResponse> {
    const cleanResi = (resi || '').trim();
    if (!cleanResi || !/^[a-zA-Z0-9._-]+$/.test(cleanResi)) {
      throw new BadRequestException('Format nomor resi tidak valid');
    }

    const isAdminOrOwner = actor.role === 'admin' || actor.role === 'owner';
    const order = await this.prisma.order.findFirst({
      where: isAdminOrOwner
        ? { tracking_number: cleanResi }
        : { tracking_number: cleanResi, user_id: actor.id },
      select: { id: true, user_id: true, shipping_courier: true },
    });

    if (!isAdminOrOwner && (!order || order.user_id !== actor.id)) {
      throw new ForbiddenException('Anda tidak memiliki izin untuk melacak resi ini');
    }

    if (this.isMockMode()) {
      const events = await this.prisma.shipmentEvent.findMany({
        where: order ? { order_id: order.id } : { tracking_number: cleanResi },
        orderBy: { updated_at: 'desc' },
      });
      return {
        success: true,
        history: events.map((e) => ({
          status: e.status,
          note: e.note,
          updated_at: e.updated_at.toISOString(),
        })),
      };
    }

    const apiKey = this.configService.getOrThrow<string>('BITESHIP_API_KEY');
    const resolvedCourier = getCourierCompany(order?.shipping_courier || courier || '') || 'jne';
    const url = `https://api.biteship.com/v1/trackings/${encodeURIComponent(cleanResi)}/couriers/${encodeURIComponent(resolvedCourier)}`;

    try {
      const res = await fetch(url, {
        headers: { Authorization: apiKey },
        signal: AbortSignal.timeout(15000),
      });
      const data = (await res.json()) as BiteshipTrackingResponse;
      if (!res.ok) {
        return { success: false, error: data.error || 'Gagal melacak paket dari Biteship' };
      }
      const sortedHistory = [...(data.history || [])].sort(
        (a, b) => new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime(),
      );
      return { success: true, history: sortedHistory };
    } catch (err) {
      this.logger.error('Biteship trackPackage error:', err);
      return { success: false, error: 'Layanan pelacakan Biteship sedang tidak tersedia' };
    }
  }

  async advanceMockShipment(
    orderId: string,
    targetStatus: 'picking_up' | 'picked' | 'in_transit' | 'dropping_off' | 'delivered' | 'returned',
    note: string | undefined,
    actor: CurrentUserPayload,
  ) {
    if (!this.isMockMode()) {
      throw new ForbiddenException('Endpoint simulasi pengiriman hanya tersedia saat SHIPPING_PROVIDER=mock');
    }

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { order_items: true },
    });
    if (!order || !order.biteship_order_id || !order.tracking_number) {
      throw new BadRequestException('Pesanan belum memiliki data pengiriman mock.');
    }

    const currentStatus = (order.status || '').trim().toLowerCase();
    if (currentStatus !== 'shipped') {
      throw new BadRequestException(
        `Simulasi pengiriman hanya dapat dijalankan pada pesanan berstatus 'shipped' (status saat ini: '${currentStatus}').`,
      );
    }

    const mappedStatus = STATUS_MAP[targetStatus];
    if (!mappedStatus) {
      throw new BadRequestException(`Status pengiriman '${targetStatus}' tidak valid.`);
    }

    const eventNote = note?.trim() || MOCK_STATUS_NOTES[targetStatus] || `Status diperbarui: ${targetStatus}`;
    const shouldRestore = mappedStatus === 'returned';

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.updateMany({
        where: { id: order.id, status: 'shipped' },
        data: {
          status: mappedStatus,
          tracking_number: order.tracking_number,
        },
      });
      if (updated.count === 0) {
        throw new ConflictException('Status pesanan berubah secara bersamaan, silakan muat ulang.');
      }

      await tx.shipmentEvent.create({
        data: {
          order_id: order.id,
          tracking_number: order.tracking_number!,
          status: targetStatus,
          note: eventNote,
        },
      });

      if (shouldRestore) {
        for (const item of order.order_items ?? []) {
          if (!item.variant_id) continue;
          await tx.produkVarian.updateMany({
            where: { id: item.variant_id },
            data: { stok: { increment: item.qty } },
          });
        }
        if (order.promo_code) {
          await restorePromoUsage(tx, order.promo_code, this.logger);
        }
      }
    });

    this.eventsService.emitOrderUpdate(order.id, order.user_id, mappedStatus);

    await this.auditService.log({
      userId: actor.id,
      userEmail: actor.email,
      userRole: actor.role,
      action: 'update_order_status',
      entityType: 'order',
      entityId: order.id,
      details: {
        invoice_number: order.invoice_number,
        mock_biteship_status: targetStatus,
        mapped_status: mappedStatus,
      },
    });

    return {
      success: true,
      order_id: order.id,
      status: mappedStatus,
      tracking_status: targetStatus,
      note: eventNote,
    };
  }

  async verifyWebhookViaApi(biteshipOrderId: string): Promise<{ status: string; waybill_id?: string }> {
    if (this.isMockMode()) {
      throw new ForbiddenException('BITESHIP_WEBHOOK_SECRET wajib diisi pada mode lokal');
    }

    if (typeof biteshipOrderId !== 'string' || !biteshipOrderId.trim()) {
      throw new BadRequestException('order_id tidak valid');
    }

    const localOrder = await this.prisma.order.findFirst({
      where: { biteship_order_id: biteshipOrderId },
      select: { id: true },
    });
    if (!localOrder) {
      throw new ForbiddenException('Biteship order tidak dikenal');
    }

    const apiKey = this.configService.getOrThrow<string>('BITESHIP_API_KEY');
    const res = await fetch(
      `https://api.biteship.com/v1/orders/${encodeURIComponent(biteshipOrderId)}`,
      {
        headers: { Authorization: apiKey },
        signal: AbortSignal.timeout(10000),
      },
    );
    const data = (await res.json()) as { status?: string; courier?: { waybill_id?: string } };
    if (!res.ok || !data.status) {
      throw new ForbiddenException('Verifikasi webhook Biteship via API gagal');
    }
    return { status: data.status, waybill_id: data.courier?.waybill_id };
  }

  async handleWebhook(payload: BiteshipWebhookPayload) {
    if (!payload || typeof payload !== 'object') {
      return { success: true, message: 'Webhook ping diterima' };
    }

    const biteshipOrderId = typeof payload.order_id === 'string' ? payload.order_id.trim() : '';
    const rawStatus = typeof payload.status === 'string' ? payload.status.trim().toLowerCase() : '';
    const rawWaybill =
      payload.waybill_id ?? payload.courier_waybill_id ?? payload.courier?.waybill_id ?? null;
    const waybillId = typeof rawWaybill === 'string' && rawWaybill.trim() ? rawWaybill.trim() : null;

    if (!biteshipOrderId || !rawStatus) {
      return { success: true, message: 'Webhook ping diterima' };
    }

    const mappedStatus = STATUS_MAP[rawStatus];
    if (!mappedStatus) {
      return { success: true, message: `Status '${rawStatus}' diabaikan` };
    }

    const order = await this.prisma.order.findFirst({
      where: { biteship_order_id: biteshipOrderId },
      include: { order_items: true },
    });

    if (!order) {
      return { success: true, message: 'Order tidak ditemukan di database' };
    }

    const currentStatus = (order.status || '').trim().toLowerCase();
    if ((BITESHIP_TERMINAL_STATUSES as readonly string[]).includes(currentStatus)) {
      return { success: true, message: `Order sudah pada status terminal (${currentStatus})`, status: currentStatus };
    }

    if (currentStatus === 'cancel_requested' && mappedStatus === 'shipped') {
      return {
        success: true,
        message: `Abaikan transisi ${currentStatus} -> ${mappedStatus}`,
        order_id: order.id,
        status: currentStatus,
      };
    }

    // Penjemputan kurir dibatalkan/ditolak oleh ekspedisi ≠ pesanan dibatalkan oleh pembeli.
    // Kembalikan ke status 'paid' dan kosongkan data pengiriman agar admin bisa pesan ulang
    // kurir atau memproses refund tanpa mengunci pesanan di status terminal 'cancelled'.
    if (rawStatus === 'cancelled' || rawStatus === 'rejected') {
      if (currentStatus !== 'shipped') {
        return {
          success: true,
          message: `Abaikan pembatalan kurir untuk pesanan berstatus ${currentStatus}`,
          order_id: order.id,
          status: currentStatus,
        };
      }

      const resetCount = await this.prisma.order.updateMany({
        where: { id: order.id, status: 'shipped', biteship_order_id: biteshipOrderId },
        data: {
          status: 'paid',
          biteship_order_id: null,
          tracking_number: null,
          shipment_requested_at: null,
        },
      });

      if (resetCount.count > 0) {
        this.eventsService.emitOrderUpdate(order.id, order.user_id, 'paid');
        return {
          success: true,
          order_id: order.id,
          status: 'paid',
          message: 'Pengiriman dibatalkan oleh kurir; pesanan dikembalikan ke status paid.',
        };
      }

      const latest = await this.prisma.order.findUnique({
        where: { id: order.id },
        select: { status: true },
      });
      return {
        success: true,
        order_id: order.id,
        status: (latest?.status || currentStatus).trim().toLowerCase(),
      };
    }

    const shouldRestore =
      mappedStatus === 'returned' &&
      currentStatus !== mappedStatus;

    const excludedStatuses: string[] = [...BITESHIP_TERMINAL_STATUSES];
    if (mappedStatus === 'shipped') {
      excludedStatuses.push('cancel_requested');
    }

    const updatedCount = await this.prisma.$transaction(async (tx) => {
      const res = await tx.order.updateMany({
        where: {
          id: order.id,
          status: { notIn: excludedStatuses },
        },
        data: {
          status: mappedStatus,
          ...(waybillId ? { tracking_number: waybillId } : {}),
        },
      });

      if (res.count > 0 && shouldRestore) {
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
      }

      return res.count;
    });

    if (updatedCount === 0) {
      const latest = await this.prisma.order.findUnique({
        where: { id: order.id },
        select: { status: true },
      });
      const actualStatus = (latest?.status || currentStatus).trim().toLowerCase();
      this.logger.warn(
        `Webhook Biteship race pada order ${order.id}: expected non-terminal, actual '${actualStatus}'`,
      );
      return {
        success: true,
        message: `Status pesanan berubah secara bersamaan (${actualStatus})`,
        order_id: order.id,
        status: actualStatus,
      };
    }

    this.eventsService.emitOrderUpdate(order.id, order.user_id, mappedStatus);

    return {
      success: true,
      order_id: order.id,
      status: mappedStatus,
    };
  }
}
