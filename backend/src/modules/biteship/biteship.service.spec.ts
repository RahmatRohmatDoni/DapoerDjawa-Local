import * as crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';

import { EventsService } from '../../common/events/events.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CurrentUserPayload } from '../../types';
import { AuditService } from '../audit/audit.service';
import { BiteshipController } from './biteship.controller';
import { BiteshipService } from './biteship.service';

describe('BiteshipService', () => {
  const originalFetch = global.fetch;

  const createService = async (provider: 'mock' | 'biteship' = 'mock') => {
    const prisma: any = {
      order: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        updateMany: jest.fn(),
      },
      shipmentEvent: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      produkVarian: {
        updateMany: jest.fn(),
      },
      promoCode: {
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    };
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };
    const eventsService = { emitOrderUpdate: jest.fn() };
    const configService = {
      get: jest.fn((key: string, fallback?: string) => {
        if (key === 'SHIPPING_PROVIDER') return provider;
        return fallback;
      }),
      getOrThrow: jest.fn((key: string) => {
        if (key === 'BITESHIP_API_KEY') return 'bs-key';
        if (key === 'BITESHIP_ORIGIN_AREA_ID') return 'ORIGIN-1';
        throw new Error(`Missing ${key}`);
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BiteshipService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: configService },
        { provide: AuditService, useValue: auditService },
        { provide: EventsService, useValue: eventsService },
      ],
    }).compile();

    return {
      service: module.get<BiteshipService>(BiteshipService),
      prisma,
      auditService,
      eventsService,
    };
  };

  beforeEach(() => {
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.clearAllMocks();
    global.fetch = originalFetch;
  });

  const admin: CurrentUserPayload = { id: 'admin-1', email: 'admin@gmail.com', role: 'admin' };
  const customer: CurrentUserPayload = { id: 'user-1', email: 'budi@gmail.com', role: 'user' };
  const paidOrder = {
    id: 'order-1',
    invoice_number: 'INV-001',
    user_id: 'user-1',
    status: 'paid',
    biteship_order_id: null,
    tracking_number: null,
    customer_name: 'Budi',
    customer_phone: '08123456789',
    shipping_address: 'Jl. Sudirman No. 1',
    shipping_postal_code: '76114',
    shipping_area_id: 'IDNP15IDNC26IDND277',
    shipping_courier: 'JNE - REG',
    shipping_cost: 9000,
    grand_total: 159000,
    total_weight: 800,
    total_length: 14,
    total_width: 14,
    total_height: 11,
    promo_code: 'LEBARAN26',
    order_items: [{ id: 'oi-1', variant_id: 'v-1', qty: 2 }],
  };

  describe('createOrder', () => {
    it('generates mock waybill, creates shipment_event, marks order shipped, and emits SSE', async () => {
      const { service, prisma, eventsService, auditService } = await createService('mock');
      prisma.order.findUnique.mockResolvedValue(paidOrder);
      prisma.order.updateMany.mockResolvedValue({ count: 1 });
      prisma.shipmentEvent.create.mockResolvedValue({ id: 'ev-1' });

      const res = await service.createOrder('order-1', admin);

      expect(res.success).toBe(true);
      expect(res.status).toBe('shipped');
      expect(res.biteship_order_id).toMatch(/^MOCK-BS-/);
      expect(res.tracking_number).toMatch(/^JNE/);
      expect(prisma.shipmentEvent.create).toHaveBeenCalled();
      expect(eventsService.emitOrderUpdate).toHaveBeenCalledWith('order-1', 'user-1', 'shipped');
      expect(auditService.log).toHaveBeenCalled();
    });

    it('rejects missing order, non-paid order, already shipped order, or concurrent claim', async () => {
      const { service, prisma } = await createService('mock');

      prisma.order.findUnique.mockResolvedValueOnce(null);
      await expect(service.createOrder('missing', admin)).rejects.toThrow(NotFoundException);

      prisma.order.findUnique.mockResolvedValueOnce({ ...paidOrder, status: 'pending' });
      await expect(service.createOrder('order-1', admin)).rejects.toThrow(BadRequestException);

      prisma.order.findUnique.mockResolvedValueOnce({ ...paidOrder, biteship_order_id: 'BS-1' });
      await expect(service.createOrder('order-1', admin)).rejects.toThrow(ConflictException);

      prisma.order.findUnique.mockResolvedValueOnce(paidOrder);
      prisma.order.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(service.createOrder('order-1', admin)).rejects.toThrow(ConflictException);
    });

    it('persists the created Biteship order id instead of releasing the claim when DB save transaction fails', async () => {
      const { service, prisma } = await createService('mock');
      prisma.order.findUnique.mockResolvedValueOnce(paidOrder);
      prisma.order.updateMany
        .mockResolvedValueOnce({ count: 1 }) // claim succeeds
        .mockRejectedValueOnce(new Error('DB transient error')) // save inside tx fails
        .mockResolvedValueOnce({ count: 1 }); // persist external id

      await expect(service.createOrder('order-1', admin)).rejects.toThrow(InternalServerErrorException);
      expect(prisma.order.updateMany).toHaveBeenLastCalledWith({
        where: { id: 'order-1', biteship_order_id: null },
        data: expect.objectContaining({
          biteship_order_id: expect.stringMatching(/^MOCK-BS-/),
          shipment_requested_at: expect.any(Date),
        }),
      });
    });
  });

  describe('trackPackage & advanceMockShipment & handleWebhook', () => {
    it('tracks offline mock shipment events by order_id and scopes customer lookup with user_id', async () => {
      const { service, prisma } = await createService('mock');
      prisma.order.findFirst.mockResolvedValue({
        id: 'order-1',
        user_id: 'user-1',
        shipping_courier: 'JNE - REG',
      });
      prisma.shipmentEvent.findMany.mockResolvedValue([
        { status: 'confirmed', note: 'Dibuat lokal', updated_at: new Date('2026-01-01T00:00:00Z') },
      ]);

      const own = await service.trackPackage('JNE2026ABC', 'jne', customer);
      expect(own.success).toBe(true);
      expect(own.history).toHaveLength(1);
      expect(prisma.order.findFirst).toHaveBeenCalledWith({
        where: { tracking_number: 'JNE2026ABC', user_id: 'user-1' },
        select: { id: true, user_id: true, shipping_courier: true },
      });
      expect(prisma.shipmentEvent.findMany).toHaveBeenCalledWith({
        where: { order_id: 'order-1' },
        orderBy: { updated_at: 'desc' },
      });

      await expect(
        service.trackPackage('JNE2026ABC', 'jne', { id: 'other-user', email: 'o@gmail.com', role: 'user' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('advances mock shipment atomically, rejects non-shipped orders, and restores stock/promo on returned', async () => {
      const { service, prisma, eventsService } = await createService('mock');
      prisma.order.findUnique.mockResolvedValueOnce({
        ...paidOrder,
        status: 'delivered',
        biteship_order_id: 'MOCK-BS-1234',
        tracking_number: 'JNE2026ABC',
      });
      await expect(
        service.advanceMockShipment('order-1', 'in_transit', undefined, admin),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.shipmentEvent.create).not.toHaveBeenCalled();

      prisma.order.findUnique.mockResolvedValueOnce({
        ...paidOrder,
        status: 'shipped',
        biteship_order_id: 'MOCK-BS-1234',
        tracking_number: 'JNE2026ABC',
      });
      prisma.order.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.shipmentEvent.create.mockResolvedValueOnce({ id: 'ev-2' });

      const delivered = await service.advanceMockShipment('order-1', 'delivered', undefined, admin);
      expect(delivered.status).toBe('delivered');
      expect(eventsService.emitOrderUpdate).toHaveBeenCalledWith('order-1', 'user-1', 'delivered');

      prisma.order.findUnique.mockResolvedValueOnce({
        ...paidOrder,
        status: 'shipped',
        biteship_order_id: 'MOCK-BS-1234',
        tracking_number: 'JNE2026ABC',
      });
      prisma.order.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.shipmentEvent.create.mockResolvedValueOnce({ id: 'ev-3' });
      prisma.produkVarian.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.promoCode.updateMany.mockResolvedValueOnce({ count: 1 });

      const returnedMock = await service.advanceMockShipment('order-1', 'returned', undefined, admin);
      expect(returnedMock.status).toBe('returned');
      expect(prisma.produkVarian.updateMany).toHaveBeenCalledWith({
        where: { id: 'v-1' },
        data: { stok: { increment: 2 } },
      });
      expect(prisma.promoCode.updateMany).toHaveBeenCalled();

      // Direct webhook returned also restores stock/promo
      jest.clearAllMocks();
      prisma.order.findFirst.mockResolvedValueOnce({
        ...paidOrder,
        status: 'shipped',
        biteship_order_id: 'MOCK-BS-1234',
        tracking_number: 'JNE2026ABC',
      });
      prisma.order.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.produkVarian.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.promoCode.updateMany.mockResolvedValueOnce({ count: 1 });
      const returned = await service.handleWebhook({
        event: 'order.status',
        order_id: 'MOCK-BS-1234',
        status: 'returned',
      });
      expect(returned.status).toBe('returned');
      expect(prisma.produkVarian.updateMany).toHaveBeenCalledWith({
        where: { id: 'v-1' },
        data: { stok: { increment: 2 } },
      });
    });

    it('guards cancel_requested from shipped overwrite, handles non-string webhook fields, and returns actual status on race', async () => {
      const { service, prisma, eventsService } = await createService('mock');

      // Non-string order_id/status treated safely as ping
      const ping = await service.handleWebhook({
        order_id: 123 as unknown as string,
        status: {} as unknown as string,
      });
      expect(ping.success).toBe(true);

      // cancel_requested must NOT be overwritten by non-terminal shipped webhook
      prisma.order.findFirst.mockResolvedValueOnce({
        ...paidOrder,
        status: 'cancel_requested',
        biteship_order_id: 'MOCK-BS-1234',
      });
      const ignored = await service.handleWebhook({
        order_id: 'MOCK-BS-1234',
        status: 'in_transit',
      });
      expect(ignored.status).toBe('cancel_requested');
      expect(prisma.order.updateMany).not.toHaveBeenCalled();

      // Concurrent race (updatedCount === 0) returns actual DB status
      prisma.order.findFirst.mockResolvedValueOnce({
        ...paidOrder,
        status: 'shipped',
        biteship_order_id: 'MOCK-BS-1234',
      });
      prisma.order.updateMany.mockResolvedValueOnce({ count: 0 });
      prisma.order.findUnique.mockResolvedValueOnce({ status: 'delivered' });

      const race = await service.handleWebhook({
        order_id: 'MOCK-BS-1234',
        status: 'returned',
      });
      expect(race.status).toBe('delivered');
      expect(eventsService.emitOrderUpdate).not.toHaveBeenCalled();
    });
  });

  describe('BiteshipController webhook signature & input guards', () => {
    it('rejects non-string webhook fields with 400 and multibyte UTF-8 signature with 403 while accepting uppercase hex', async () => {
      const biteshipService = {
        handleWebhook: jest.fn().mockResolvedValue({ success: true }),
        verifyWebhookViaApi: jest.fn(),
      };
      const secret = 'test-webhook-secret';
      const configService = {
        get: jest.fn((key: string, fallback?: string) =>
          key === 'BITESHIP_WEBHOOK_SECRET' ? secret : fallback,
        ),
      };
      const controller = new BiteshipController(
        biteshipService as unknown as BiteshipService,
        configService as unknown as ConfigService,
      );

      await expect(
        controller.handleWebhook(
          { order_id: 123 as unknown as string, status: 'delivered' },
          { headers: {} } as never,
        ),
      ).rejects.toThrow(BadRequestException);

      const rawBody = Buffer.from(JSON.stringify({ order_id: 'BS-1', status: 'delivered' }));
      await expect(
        controller.handleWebhook(
          { order_id: 'BS-1', status: 'delivered' },
          { headers: { 'x-biteship-signature': 'é'.repeat(64) }, rawBody } as never,
        ),
      ).rejects.toThrow(ForbiddenException);

      const validUpper = crypto.createHmac('sha256', secret).update(rawBody.toString('utf8')).digest('hex').toUpperCase();
      const ok = await controller.handleWebhook(
        { order_id: 'BS-1', status: 'delivered' },
        { headers: { 'x-biteship-signature': `sha256=${validUpper}` }, rawBody } as never,
      );
      expect(ok).toEqual({ success: true });
      expect(biteshipService.handleWebhook).toHaveBeenCalled();

      // Static secret header also accepted
      const okStatic = await controller.handleWebhook(
        { order_id: 'BS-1', status: 'delivered' },
        { headers: { 'x-biteship-signature': secret }, rawBody } as never,
      );
      expect(okStatic).toEqual({ success: true });

      // Live biteship mode without x-biteship-signature falls back to verifyWebhookViaApi
      const liveConfigService = {
        get: jest.fn((key: string, fallback?: string) => {
          if (key === 'BITESHIP_WEBHOOK_SECRET') return secret;
          if (key === 'SHIPPING_PROVIDER') return 'biteship';
          return fallback;
        }),
      };
      biteshipService.verifyWebhookViaApi.mockResolvedValueOnce({ status: 'delivered', waybill_id: 'JNE123' });
      const liveController = new BiteshipController(
        biteshipService as unknown as BiteshipService,
        liveConfigService as unknown as ConfigService,
      );
      const okLive = await liveController.handleWebhook(
        { order_id: 'BS-1', status: 'delivered' },
        { headers: {}, rawBody } as never,
      );
      expect(okLive).toEqual({ success: true });
      expect(biteshipService.verifyWebhookViaApi).toHaveBeenCalledWith('BS-1');
    });
  });
});
