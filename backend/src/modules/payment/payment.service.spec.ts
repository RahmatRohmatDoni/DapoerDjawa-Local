import * as crypto from 'node:crypto';
import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';

import { EventsService } from '../../common/events/events.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CurrentUserPayload } from '../../types';
import { PaymentService } from './payment.service';

describe('PaymentService', () => {
  const SERVER_KEY = 'local-mock-midtrans-server-key';
  const originalFetch = global.fetch;

  const sign = (orderId: string, statusCode: string, grossAmount: string) =>
    crypto
      .createHash('sha512')
      .update(`${orderId}${statusCode}${grossAmount}${SERVER_KEY}`)
      .digest('hex');

  const createService = async (provider: 'mock' | 'midtrans' = 'mock') => {
    const prisma: any = {
      order: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn(),
      },
      produkVarian: {
        updateMany: jest.fn(),
      },
      promoCode: {
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    };
    const eventsService = {
      emitOrderUpdate: jest.fn(),
    };
    const configService = {
      get: jest.fn((key: string, fallback?: string) => {
        if (key === 'PAYMENT_PROVIDER') return provider;
        if (key === 'MIDTRANS_SERVER_KEY') return SERVER_KEY;
        if (key === 'MIDTRANS_IS_PRODUCTION') return 'false';
        if (key === 'FRONTEND_URL') return 'http://localhost:3000';
        return fallback;
      }),
      getOrThrow: jest.fn((key: string) => {
        if (key === 'MIDTRANS_SERVER_KEY') return SERVER_KEY;
        throw new Error(`Missing ${key}`);
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: configService },
        { provide: EventsService, useValue: eventsService },
      ],
    }).compile();

    return {
      service: module.get<PaymentService>(PaymentService),
      prisma,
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

  const orderId = '11111111-1111-4111-8111-111111111111';
  const baseOrder = {
    id: orderId,
    invoice_number: 'INV-TEST-001',
    user_id: 'user-1',
    status: 'pending',
    grand_total: 150000,
    promo_code: 'LEBARAN26',
    customer_name: 'Budi',
    customer_phone: '08123456789',
    payment_method: null,
    order_items: [{ id: 'oi-1', variant_id: 'v-1', qty: 2 }],
  };

  const customer: CurrentUserPayload = { id: 'user-1', email: 'budi@gmail.com', role: 'user' };
  const admin: CurrentUserPayload = { id: 'admin-1', email: 'admin@gmail.com', role: 'admin' };

  describe('createSnapToken', () => {
    it('returns local mock snap token when PAYMENT_PROVIDER=mock', async () => {
      const { service, prisma } = await createService('mock');
      prisma.order.findFirst.mockResolvedValue(baseOrder);

      const res = await service.createSnapToken(orderId, 'user-1');

      expect(res.provider).toBe('mock');
      expect(res.token).toContain('mock-snap-');
      expect(res.gross_amount).toBe(150000);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('rejects missing, non-pending, or zero-amount orders', async () => {
      const { service, prisma } = await createService('mock');
      prisma.order.findFirst.mockResolvedValueOnce(null);
      await expect(service.createSnapToken(orderId, 'user-1')).rejects.toThrow(NotFoundException);

      prisma.order.findFirst.mockResolvedValueOnce({ ...baseOrder, status: 'paid' });
      await expect(service.createSnapToken(orderId, 'user-1')).rejects.toThrow(BadRequestException);

      prisma.order.findFirst.mockResolvedValueOnce({ ...baseOrder, grand_total: 0 });
      await expect(service.createSnapToken(orderId, 'user-1')).rejects.toThrow(BadRequestException);
    });

    it('requests Midtrans Snap API when PAYMENT_PROVIDER=midtrans and retries duplicate order_id', async () => {
      const { service, prisma } = await createService('midtrans');
      prisma.order.findFirst.mockResolvedValue(baseOrder);
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: false,
          json: jest.fn().mockResolvedValue({ error_messages: ['order_id already been used'] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: jest.fn().mockResolvedValue({ token: 'real-snap-token' }),
        });

      const res = await service.createSnapToken(orderId, 'user-1');
      expect(res).toEqual({ token: 'real-snap-token', provider: 'midtrans' });
      expect(global.fetch).toHaveBeenCalledTimes(2);
      expect(prisma.order.updateMany).toHaveBeenCalledWith({
        where: { id: orderId, status: 'pending' },
        data: { midtrans_order_id: expect.stringMatching(new RegExp(`^${orderId}-`)) },
      });

      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('network error'));
      await expect(service.createSnapToken(orderId, 'user-1')).rejects.toThrow(BadGatewayException);
    });
  });

  describe('simulateMockPayment & handleWebhook', () => {
    it('simulates settlement payment locally via SHA-512 verified handleWebhook and emits SSE', async () => {
      const { service, prisma, eventsService } = await createService('mock');
      prisma.order.findUnique.mockResolvedValue(baseOrder);
      prisma.order.updateMany.mockResolvedValue({ count: 1 });

      const res = await service.simulateMockPayment(orderId, 'settlement', 'bca_va', customer);

      expect(res).toEqual(
        expect.objectContaining({
          success: true,
          status: 'paid',
          payment_method: 'BCA Virtual Account',
        }),
      );
      expect(eventsService.emitOrderUpdate).toHaveBeenCalledWith(orderId, 'user-1', 'paid');
    });

    it('blocks non-admin refund simulation and blocks simulation in midtrans mode', async () => {
      const { service, prisma } = await createService('mock');
      prisma.order.findUnique.mockResolvedValue(baseOrder);
      await expect(
        service.simulateMockPayment(orderId, 'refund', 'qris', customer),
      ).rejects.toThrow(ForbiddenException);

      const { service: liveService } = await createService('midtrans');
      await expect(
        liveService.simulateMockPayment(orderId, 'settlement', 'qris', admin),
      ).rejects.toThrow(ForbiddenException);
    });

    it('restores stock and promo usage when webhook transitions pending -> cancelled/expired', async () => {
      const { service, prisma, eventsService } = await createService('mock');
      prisma.order.findUnique.mockResolvedValue(baseOrder);
      prisma.order.updateMany.mockResolvedValue({ count: 1 });
      prisma.produkVarian.updateMany.mockResolvedValue({ count: 1 });
      prisma.promoCode.updateMany.mockResolvedValue({ count: 1 });

      const res = await service.handleWebhook({
        order_id: orderId,
        status_code: '202',
        gross_amount: '150000.00',
        signature_key: sign(orderId, '202', '150000.00'),
        transaction_status: 'expire',
        payment_type: 'qris',
      });

      expect(res.status).toBe('cancelled');
      expect(prisma.produkVarian.updateMany).toHaveBeenCalledWith({
        where: { id: 'v-1' },
        data: { stok: { increment: 2 } },
      });
      expect(prisma.promoCode.updateMany).toHaveBeenCalled();
      expect(eventsService.emitOrderUpdate).toHaveBeenCalledWith(orderId, 'user-1', 'cancelled');
    });

    it('rejects invalid signature or gross_amount mismatch and ignores terminal statuses', async () => {
      const { service, prisma } = await createService('mock');

      await expect(
        service.handleWebhook({
          order_id: orderId,
          status_code: '200',
          gross_amount: '150000.00',
          signature_key: 'bad-sig',
          transaction_status: 'settlement',
          payment_type: 'qris',
        }),
      ).rejects.toThrow(ForbiddenException);

      prisma.order.findUnique.mockResolvedValueOnce(baseOrder);
      await expect(
        service.handleWebhook({
          order_id: orderId,
          status_code: '200',
          gross_amount: '99999.00',
          signature_key: sign(orderId, '200', '99999.00'),
          transaction_status: 'settlement',
          payment_type: 'qris',
        }),
      ).rejects.toThrow(ForbiddenException);

      prisma.order.findUnique.mockResolvedValueOnce({ ...baseOrder, status: 'delivered' });
      const ignored = await service.handleWebhook({
        order_id: orderId,
        status_code: '200',
        gross_amount: '150000.00',
        signature_key: sign(orderId, '200', '150000.00'),
        transaction_status: 'cancel',
        payment_type: 'qris',
      });
      expect(ignored.status).toBe('delivered');
    });

    it('blocks draft payment bypass, zero-total simulation, and unpaid refund simulation', async () => {
      const { service, prisma } = await createService('mock');

      prisma.order.findUnique.mockResolvedValueOnce({ ...baseOrder, status: 'draft' });
      await expect(
        service.simulateMockPayment(orderId, 'settlement', 'qris', customer),
      ).rejects.toThrow(BadRequestException);

      prisma.order.findUnique.mockResolvedValueOnce({ ...baseOrder, status: 'pending', grand_total: 0 });
      await expect(
        service.simulateMockPayment(orderId, 'settlement', 'qris', customer),
      ).rejects.toThrow(BadRequestException);

      prisma.order.findUnique.mockResolvedValueOnce({ ...baseOrder, status: 'pending' });
      await expect(
        service.simulateMockPayment(orderId, 'refund', '', admin),
      ).rejects.toThrow(BadRequestException);

      prisma.order.findUnique.mockResolvedValueOnce({ ...baseOrder, status: 'draft' });
      await expect(
        service.handleWebhook({
          order_id: orderId,
          status_code: '200',
          gross_amount: '150000.00',
          signature_key: sign(orderId, '200', '150000.00'),
          transaction_status: 'settlement',
          payment_type: 'qris',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('preserves payment_method on mock refund and does not restore stock on shipped -> refunded or partial_refund', async () => {
      const { service, prisma } = await createService('mock');

      // Paid -> refunded preserves original payment_method and restores stock
      prisma.order.findUnique.mockResolvedValue({
        ...baseOrder,
        status: 'paid',
        payment_method: 'BCA Virtual Account',
      });
      prisma.order.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.produkVarian.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.promoCode.updateMany.mockResolvedValueOnce({ count: 1 });

      const refundedPaid = await service.simulateMockPayment(orderId, 'refund', '', admin);
      expect(refundedPaid.status).toBe('refunded');
      expect(refundedPaid.payment_method).toBe('BCA Virtual Account');
      expect(prisma.produkVarian.updateMany).toHaveBeenCalledTimes(1);

      // Shipped -> refunded does NOT auto-restore warehouse stock
      jest.clearAllMocks();
      prisma.order.findUnique.mockResolvedValue({
        ...baseOrder,
        status: 'shipped',
        payment_method: 'BCA Virtual Account',
      });
      prisma.order.updateMany.mockResolvedValueOnce({ count: 1 });

      const refundedShipped = await service.simulateMockPayment(orderId, 'refund', '', admin);
      expect(refundedShipped.status).toBe('refunded');
      expect(refundedShipped.payment_method).toBe('BCA Virtual Account');
      expect(prisma.produkVarian.updateMany).not.toHaveBeenCalled();

      // partial_refund does NOT mark terminal refunded or restore stock
      jest.clearAllMocks();
      prisma.order.findUnique.mockResolvedValueOnce({ ...baseOrder, status: 'paid', payment_method: 'qris' });
      const partial = await service.handleWebhook({
        order_id: orderId,
        status_code: '200',
        gross_amount: '150000.00',
        signature_key: sign(orderId, '200', '150000.00'),
        transaction_status: 'partial_refund',
        payment_type: 'qris',
      });
      expect(partial.status).toBe('paid');
      expect(prisma.order.updateMany).not.toHaveBeenCalled();
      expect(prisma.produkVarian.updateMany).not.toHaveBeenCalled();
    });

    it('handles multibyte UTF-8 signature safely, validates webhook field types, accepts uppercase hex, and returns actual DB status on race', async () => {
      const { service, prisma, eventsService } = await createService('mock');

      // Non-string fields and NaN gross_amount -> 400 BadRequestException
      await expect(
        service.handleWebhook({
          order_id: 123 as unknown as string,
          status_code: '200',
          gross_amount: '150000.00',
          signature_key: 'abc',
          transaction_status: 'settlement',
          payment_type: 'qris',
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.handleWebhook({
          order_id: orderId,
          status_code: '200',
          gross_amount: 'NaN',
          signature_key: sign(orderId, '200', 'NaN'),
          transaction_status: 'settlement',
          payment_type: 'qris',
        }),
      ).rejects.toThrow(BadRequestException);

      // Multibyte UTF-8 signature matching char length (128 chars, 256 bytes) -> ForbiddenException (NOT RangeError 500)
      await expect(
        service.handleWebhook({
          order_id: orderId,
          status_code: '200',
          gross_amount: '150000.00',
          signature_key: 'é'.repeat(128),
          transaction_status: 'settlement',
          payment_type: 'qris',
        }),
      ).rejects.toThrow(ForbiddenException);

      // Uppercase hex signature + concurrent race (updated === 0) returns actual DB status
      prisma.order.findUnique
        .mockResolvedValueOnce(baseOrder)
        .mockResolvedValueOnce({ status: 'cancelled', payment_method: null });
      prisma.order.updateMany.mockResolvedValueOnce({ count: 0 });

      const raceRes = await service.handleWebhook({
        order_id: orderId,
        status_code: '200',
        gross_amount: '150000.00',
        signature_key: sign(orderId, '200', '150000.00').toUpperCase(),
        transaction_status: 'settlement',
        payment_type: 'qris',
      });
      expect(raceRes.status).toBe('cancelled');
      expect(eventsService.emitOrderUpdate).not.toHaveBeenCalled();

      // pending -> refunded ignored
      prisma.order.findUnique.mockResolvedValueOnce(baseOrder);
      const pendingRefund = await service.handleWebhook({
        order_id: orderId,
        status_code: '202',
        gross_amount: '150000.00',
        signature_key: sign(orderId, '202', '150000.00'),
        transaction_status: 'refund',
        payment_type: 'qris',
      });
      expect(pendingRefund.status).toBe('pending');
    });

    it('formats echannel as Mandiri Bill Payment and ignores partial_chargeback without changing status', async () => {
      const { service, prisma } = await createService('mock');

      prisma.order.findUnique.mockResolvedValueOnce(baseOrder);
      prisma.order.updateMany.mockResolvedValueOnce({ count: 1 });
      const echannelRes = await service.handleWebhook({
        order_id: orderId,
        status_code: '200',
        gross_amount: '150000.00',
        signature_key: sign(orderId, '200', '150000.00'),
        transaction_status: 'settlement',
        payment_type: 'echannel',
      });
      expect(echannelRes.status).toBe('paid');
      expect(echannelRes.payment_method).toBe('Mandiri Bill Payment');

      jest.clearAllMocks();
      prisma.order.findUnique.mockResolvedValueOnce({
        ...baseOrder,
        status: 'delivered',
        payment_method: 'Mandiri Bill Payment',
      });
      const partialCb = await service.handleWebhook({
        order_id: orderId,
        status_code: '200',
        gross_amount: '150000.00',
        signature_key: sign(orderId, '200', '150000.00'),
        transaction_status: 'partial_chargeback',
        payment_type: 'echannel',
      });
      expect(partialCb.status).toBe('delivered');
      expect(prisma.order.updateMany).not.toHaveBeenCalled();
    });
  });
});
