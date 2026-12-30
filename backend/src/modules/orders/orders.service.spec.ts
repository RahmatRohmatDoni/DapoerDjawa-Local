import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { EventsService } from '../../common/events/events.service';
import { PrismaService } from '../../prisma/prisma.service';
import { PaymentService } from '../payment/payment.service';
import { ShippingService } from '../shipping/shipping.service';
import { OrdersService } from './orders.service';

describe('OrdersService', () => {
  let service: OrdersService;
  let prisma: {
    order: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      updateMany: jest.Mock;
    };
    cartItem: { findMany: jest.Mock; deleteMany: jest.Mock };
    produkVarian: { updateMany: jest.Mock };
    promoCode: { findUnique: jest.Mock; updateMany: jest.Mock; update: jest.Mock };
    user: { update: jest.Mock };
    $executeRaw: jest.Mock;
    $transaction: jest.Mock;
  };
  let shippingService: { getRates: jest.Mock };
  let eventsService: { emitOrderUpdate: jest.Mock };
  let paymentService: { cancelMidtransTransaction: jest.Mock };

  beforeEach(async () => {
    prisma = {
      order: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
      cartItem: { findMany: jest.fn(), deleteMany: jest.fn() },
      produkVarian: { updateMany: jest.fn() },
      promoCode: { findUnique: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
      user: { update: jest.fn().mockResolvedValue({}) },
      $executeRaw: jest.fn().mockResolvedValue(1),
      $transaction: jest.fn(async (cb: (tx: unknown) => unknown) => cb(prisma)),
    };
    shippingService = { getRates: jest.fn() };
    eventsService = { emitOrderUpdate: jest.fn() };
    paymentService = { cancelMidtransTransaction: jest.fn().mockResolvedValue(true) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: prisma },
        { provide: ShippingService, useValue: shippingService },
        { provide: EventsService, useValue: eventsService },
        { provide: PaymentService, useValue: paymentService },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
  });

  afterEach(() => {
    service.onModuleDestroy();
    jest.clearAllMocks();
  });

  describe('validatePromo', () => {
    it('calculates percentage promo capped by max_discount', async () => {
      prisma.promoCode.findUnique.mockResolvedValue({
        id: 'p1',
        code: 'LEBARAN26',
        is_active: true,
        discount_type: 'percentage',
        discount_value: 20,
        max_discount: 30000,
        min_order_value: 100000,
        usage_limit: 100,
        used_count: 10,
        start_date: new Date('2025-01-01T00:00:00Z'),
        end_date: new Date('2030-01-01T00:00:00Z'),
      });

      const res = await service.validatePromo('lebaran26', 250000);
      expect(res.valid).toBe(true);
      expect(res.discount_amount).toBe(30000);
    });

    it('rejects inactive, expired, exhausted, or below-minimum promo', async () => {
      prisma.promoCode.findUnique.mockResolvedValueOnce(null);
      await expect(service.validatePromo('NONE', 100000)).rejects.toThrow(BadRequestException);

      prisma.promoCode.findUnique.mockResolvedValueOnce({
        code: 'EXP',
        is_active: true,
        start_date: null,
        end_date: new Date('2020-01-01T00:00:00Z'),
        usage_limit: null,
        used_count: 0,
      });
      await expect(service.validatePromo('EXP', 100000)).rejects.toThrow(BadRequestException);

      prisma.promoCode.findUnique.mockResolvedValueOnce({
        code: 'MIN',
        is_active: true,
        start_date: null,
        end_date: null,
        usage_limit: 10,
        used_count: 10,
      });
      await expect(service.validatePromo('MIN', 100000)).rejects.toThrow(BadRequestException);
    });
  });

  describe('checkout', () => {
    it('reserves stock, applies promo, creates draft order, deletes checked-out cart items, and emits SSE', async () => {
      prisma.cartItem.findMany.mockResolvedValue([
        {
          id: 'ci-1',
          qty: 2,
          produk_varian: {
            id: 'v-1',
            ukuran: '500gr',
            price: 80000,
            img: '/nastar.png',
            produk: { nama_produk: 'Nastar Classic' },
          },
        },
      ]);
      prisma.produkVarian.updateMany.mockResolvedValue({ count: 1 });
      prisma.promoCode.findUnique.mockResolvedValue({
        id: 'p1',
        code: 'HEMAT10',
        is_active: true,
        discount_type: 'nominal',
        discount_value: 10000,
        max_discount: null,
        min_order_value: 100000,
        usage_limit: 50,
        used_count: 1,
        start_date: null,
        end_date: null,
      });
      prisma.promoCode.updateMany.mockResolvedValue({ count: 1 });
      prisma.order.create.mockResolvedValue({
        id: 'order-1',
        invoice_number: 'INV-123',
        subtotal: 160000,
        discount: 10000,
        grand_total: 150000,
      });
      prisma.cartItem.deleteMany.mockResolvedValue({ count: 1 });

      const res = await service.checkout('user-1', 'hemat10');

      expect(res.success).toBe(true);
      expect(res.grand_total).toBe(150000);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.promoCode.updateMany).toHaveBeenCalledWith({
        where: { id: 'p1', is_active: true, used_count: { lt: 50 } },
        data: { used_count: { increment: 1 } },
      });
      expect(prisma.cartItem.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ['ci-1'] }, user_id: 'user-1' },
      });
      expect(eventsService.emitOrderUpdate).toHaveBeenCalledWith('order-1', 'user-1', 'draft');
    });

    it('sorts cart items by variant_id before stock updates and throws ConflictException on concurrent cart race', async () => {
      prisma.cartItem.findMany.mockResolvedValueOnce([
        {
          id: 'ci-b',
          variant_id: 'v-b',
          qty: 1,
          produk_varian: { id: 'v-b', ukuran: '500gr', price: 80000, img: null, produk: { nama_produk: 'B' } },
        },
        {
          id: 'ci-a',
          variant_id: 'v-a',
          qty: 1,
          produk_varian: { id: 'v-a', ukuran: '250gr', price: 50000, img: null, produk: { nama_produk: 'A' } },
        },
      ]);
      prisma.produkVarian.updateMany.mockResolvedValue({ count: 1 });
      prisma.order.create.mockResolvedValue({
        id: 'order-race',
        invoice_number: 'INV-RACE',
        subtotal: 130000,
        discount: 0,
        grand_total: 130000,
      });
      // Simulate concurrent checkout already deleting one or more cart rows
      prisma.cartItem.deleteMany.mockResolvedValueOnce({ count: 0 });

      await expect(service.checkout('user-1')).rejects.toThrow(ConflictException);
      expect(prisma.produkVarian.updateMany.mock.calls[0][0].where.id).toBe('v-a');
      expect(prisma.produkVarian.updateMany.mock.calls[1][0].where.id).toBe('v-b');
    });

    it('rejects promo claim when promo was deactivated or exhausted concurrently', async () => {
      prisma.cartItem.findMany.mockResolvedValueOnce([
        {
          id: 'ci-1',
          variant_id: 'v-1',
          qty: 2,
          produk_varian: { id: 'v-1', ukuran: '500gr', price: 80000, img: null, produk: { nama_produk: 'Nastar' } },
        },
      ]);
      prisma.produkVarian.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.promoCode.findUnique.mockResolvedValueOnce({
        id: 'p-unlimited',
        code: 'ACTIVE',
        is_active: true,
        discount_type: 'nominal',
        discount_value: 10000,
        max_discount: null,
        min_order_value: 0,
        usage_limit: null,
        used_count: 0,
        start_date: null,
        end_date: null,
      });
      prisma.promoCode.updateMany.mockResolvedValueOnce({ count: 0 });

      await expect(service.checkout('user-1', 'ACTIVE')).rejects.toThrow(BadRequestException);
    });

    it('rejects empty cart or insufficient stock', async () => {
      prisma.cartItem.findMany.mockResolvedValueOnce([]);
      await expect(service.checkout('user-1')).rejects.toThrow(BadRequestException);

      prisma.cartItem.findMany.mockResolvedValueOnce([
        {
          id: 'ci-1',
          qty: 5,
          produk_varian: {
            id: 'v-1',
            ukuran: '500gr',
            price: 80000,
            produk: { nama_produk: 'Nastar' },
          },
        },
      ]);
      prisma.produkVarian.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(service.checkout('user-1')).rejects.toThrow(BadRequestException);
    });
  });

  describe('finalizeOrder', () => {
    const draftOrder = {
      id: 'order-1',
      user_id: 'user-1',
      status: 'draft',
      subtotal: 160000,
      discount: 10000,
      grand_total: 150000,
      order_items: [
        { qty: 2, produk_varian: { berat: 340, tinggi: 7, diameter: 9 } },
      ],
    };

    const payload = {
      customerName: 'Budi Santoso',
      customerPhone: '08123456789',
      shippingAddress: 'Jl. Sudirman No. 10',
      shippingCity: 'Balikpapan Selatan',
      shippingPostalCode: '76114',
      shippingCourier: 'JNE - REG',
      shippingCost: 9000,
      shippingAreaId: 'IDNP15IDNC26IDND277',
    };

    it('verifies shipping rate server-side and updates order to pending', async () => {
      prisma.order.findFirst.mockResolvedValue(draftOrder);
      shippingService.getRates.mockResolvedValue({
        data: [{ id: 'jne-reg', code: 'jne', name: 'JNE - REG', cost: 9000, estimation: '1-2 hari' }],
      });
      prisma.order.updateMany.mockResolvedValue({ count: 1 });

      const res = await service.finalizeOrder('order-1', 'user-1', payload);

      expect(res.status).toBe('pending');
      expect(res.grand_total).toBe(159000);
      // Must pass discounted itemValue (subtotal - discount = 150000), not gross subtotal (160000)
      expect(shippingService.getRates).toHaveBeenCalledWith(
        'IDNP15IDNC26IDND277',
        expect.any(Number),
        expect.any(Number),
        expect.any(Number),
        expect.any(Number),
        150000,
      );
      expect(eventsService.emitOrderUpdate).toHaveBeenCalledWith('order-1', 'user-1', 'pending');
    });

    it('rejects punctuation-only or partial-substring courier names in finalizeOrder', async () => {
      prisma.order.findFirst.mockResolvedValueOnce(draftOrder);
      await expect(
        service.finalizeOrder('order-1', 'user-1', { ...payload, shippingCourier: '---' }),
      ).rejects.toThrow(BadRequestException);
      expect(shippingService.getRates).not.toHaveBeenCalled();

      prisma.order.findFirst.mockResolvedValueOnce(draftOrder);
      shippingService.getRates.mockResolvedValueOnce({
        data: [{ id: 'jne-reg', code: 'jne', name: 'JNE - REG', cost: 9000, estimation: '1-2 hari' }],
      });
      await expect(
        service.finalizeOrder('order-1', 'user-1', { ...payload, shippingCourier: 'jne' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException on shipping cost mismatch and NotFoundException on missing order', async () => {
      prisma.order.findFirst.mockResolvedValueOnce(null);
      await expect(service.finalizeOrder('missing', 'user-1', payload)).rejects.toThrow(
        NotFoundException,
      );

      prisma.order.findFirst.mockResolvedValueOnce(draftOrder);
      shippingService.getRates.mockResolvedValueOnce({
        data: [{ id: 'jne-reg', code: 'jne', name: 'JNE - REG', cost: 25000, estimation: '1-2 hari' }],
      });
      await expect(service.finalizeOrder('order-1', 'user-1', payload)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('cancelOrder & cleanupExpiredDraftOrders', () => {
    it('transitions paid order to cancel_requested and pending order to cancelled restoring stock', async () => {
      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'order-1',
        user_id: 'user-1',
        status: 'paid',
        order_items: [],
      });
      prisma.order.updateMany.mockResolvedValueOnce({ count: 1 });

      const reqCancel = await service.cancelOrder('order-1', 'user-1');
      expect(reqCancel.status).toBe('cancel_requested');

      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'order-2',
        user_id: 'user-1',
        status: 'pending',
        promo_code: 'LEBARAN26',
        order_items: [{ variant_id: 'v-1', qty: 3 }],
      });
      prisma.order.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.produkVarian.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.promoCode.updateMany.mockResolvedValueOnce({ count: 1 });

      const cancelled = await service.cancelOrder('order-2', 'user-1');
      expect(cancelled.status).toBe('cancelled');
      expect(paymentService.cancelMidtransTransaction).toHaveBeenCalledWith('order-2');
      expect(prisma.produkVarian.updateMany).toHaveBeenCalledWith({
        where: { id: 'v-1' },
        data: { stok: { increment: 3 } },
      });

      prisma.order.findFirst.mockResolvedValueOnce({
        id: 'order-3',
        user_id: 'user-1',
        status: 'draft',
        order_items: [],
      });
      prisma.order.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(service.cancelOrder('order-3', 'user-1')).rejects.toThrow(ConflictException);
    });

    it('cleans up expired draft orders and restores stock/promo', async () => {
      prisma.order.findMany.mockResolvedValue([
        {
          id: 'draft-1',
          user_id: 'user-1',
          promo_code: 'LEBARAN26',
          order_items: [{ variant_id: 'v-1', qty: 1 }],
        },
      ]);
      prisma.order.updateMany.mockResolvedValue({ count: 1 });
      prisma.produkVarian.updateMany.mockResolvedValue({ count: 1 });
      prisma.promoCode.updateMany.mockResolvedValue({ count: 1 });

      const cleaned = await service.cleanupExpiredDraftOrders();
      expect(cleaned).toBe(1);
      expect(eventsService.emitOrderUpdate).toHaveBeenCalledWith('draft-1', 'user-1', 'cancelled');
    });
  });
});
