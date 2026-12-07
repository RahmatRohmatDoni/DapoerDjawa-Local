import * as crypto from 'crypto';

import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { BiteshipController } from './biteship.controller';
import { BiteshipService } from './biteship.service';
import { SupabaseService } from '../../config/supabase.config';
import { AuditService } from '../audit/audit.service';

describe('BiteshipService', () => {
  let service: BiteshipService;

  const mockFrom = jest.fn();
  const mockRpc = jest.fn();

  const mockSupabaseService = {
    adminClient: {
      from: mockFrom,
      rpc: mockRpc,
    },
  };

  const mockAuditService = {
    log: jest.fn().mockResolvedValue(undefined),
  };

  const originalFetch = global.fetch;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BiteshipService,
        {
          provide: SupabaseService,
          useValue: mockSupabaseService,
        },
        {
          provide: AuditService,
          useValue: mockAuditService,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, fallback?: string) => {
              if (key === 'BITESHIP_API_KEY') return 'biteship-test-key';
              return fallback ?? '';
            }),
            getOrThrow: jest.fn((key: string) => {
              const map: Record<string, string> = {
                BITESHIP_API_KEY: 'biteship-test-key',
                BITESHIP_ORIGIN_AREA_ID: 'ORIGIN_123',
              };
              if (map[key]) return map[key];
              throw new Error(`Missing: ${key}`);
            }),
          },
        },
      ],
    }).compile();

    service = module.get<BiteshipService>(BiteshipService);
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.clearAllMocks();
    global.fetch = originalFetch;
  });

  // ───── createOrder ─────

  describe('createOrder', () => {
    const validOrder = {
      id: 'order-1',
      invoice_number: 'INV-001',
      user_id: 'u1',
      status: 'paid',
      subtotal: 100000,
      discount: 0,
      shipping_cost: 15000,
      grand_total: 115000,
      shipping_courier: 'jne-reg',
      shipping_address: 'Jl. Test 123',
      customer_name: 'John',
      customer_phone: '08123',
      shipping_city: 'Jakarta',
      shipping_postal_code: '12345',
      biteship_order_id: null,
      shipment_requested_at: null,
      total_weight: 500,
      total_length: 20,
      total_width: 15,
      total_height: 10,
      shipping_area_id: 'area-1',
    };

    function mockOrderFetch(order: Record<string, unknown> | null, error: unknown = null) {
      let ordersCallCount = 0;
      mockFrom.mockImplementation((table: string) => {
        if (table === 'orders') {
          ordersCallCount++;
          if (ordersCallCount === 1) {
            return {
              select: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  maybeSingle: jest.fn().mockResolvedValue({ data: order, error }),
                }),
              }),
            };
          }
          // Subsequent calls: update for rollback or save
          return {
            update: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                is: jest.fn().mockReturnValue({
                  select: jest.fn().mockReturnValue({
                    maybeSingle: jest.fn().mockResolvedValue({
                      data: { id: 'order-1', biteship_order_id: 'BS-123', tracking_number: 'AWB-1', status: 'shipped' },
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        return {};
      });
    }

    it('should create Biteship order successfully', async () => {
      mockOrderFetch(validOrder);
      mockRpc.mockResolvedValue({ data: true, error: null });

      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          id: 'BS-123',
          status: 'confirmed',
          courier: { waybill_id: 'AWB-1' },
        }),
      });

      const result = await service.createOrder('order-1');

      expect(result.success).toBe(true);
      expect(result.biteship_order_id).toBe('BS-123');
      expect(result.tracking_number).toBe('AWB-1');
    });

    it('should throw NotFoundException when order not found', async () => {
      mockFrom.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      });

      await expect(service.createOrder('missing')).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException when order is not paid', async () => {
      mockOrderFetch({ ...validOrder, status: 'pending' });
      await expect(service.createOrder('order-1')).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException when biteship_order_id already exists', async () => {
      mockOrderFetch({ ...validOrder, biteship_order_id: 'existing-BS' });
      await expect(service.createOrder('order-1')).rejects.toThrow(ConflictException);
    });

    it('should throw BadRequestException when shipping_courier is missing', async () => {
      mockOrderFetch({ ...validOrder, shipping_courier: null });
      await expect(service.createOrder('order-1')).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException when claim_order_shipment returns false (concurrent)', async () => {
      mockOrderFetch(validOrder);
      mockRpc.mockResolvedValue({ data: false, error: null });

      await expect(service.createOrder('order-1')).rejects.toThrow(ConflictException);
    });

    it('should rollback shipment_requested_at on Biteship API timeout', async () => {
      mockOrderFetch(validOrder);
      mockRpc.mockResolvedValue({ data: true, error: null });

      const abortError = new DOMException('signal timed out', 'AbortError');
      (global.fetch as jest.Mock).mockRejectedValue(abortError);

      await expect(service.createOrder('order-1')).rejects.toThrow(BadGatewayException);
    });

    it('should rollback on Biteship API non-ok response', async () => {
      let ordersCallCount = 0;
      mockFrom.mockImplementation((table: string) => {
        if (table === 'orders') {
          ordersCallCount++;
          if (ordersCallCount === 1) {
            return {
              select: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  maybeSingle: jest.fn().mockResolvedValue({ data: validOrder, error: null }),
                }),
              }),
            };
          }
          // Rollback call
          return {
            update: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                is: jest.fn().mockResolvedValue({ error: null }),
              }),
            }),
          };
        }
        return {};
      });
      mockRpc.mockResolvedValue({ data: true, error: null });

      (global.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 422,
        json: jest.fn().mockResolvedValue({ message: 'Invalid courier' }),
      });

      await expect(service.createOrder('order-1')).rejects.toThrow(BadGatewayException);
    });

    it('should throw BadRequestException for invalid postal code', async () => {
      mockOrderFetch({ ...validOrder, shipping_postal_code: 'abc' });
      mockRpc.mockResolvedValue({ data: true, error: null });

      await expect(service.createOrder('order-1')).rejects.toThrow(BadRequestException);
    });

    it('should rollback shipment_requested_at when Biteship response is missing order ID', async () => {
      const rollbackIs = jest.fn().mockResolvedValue({ error: null });
      let ordersCallCount = 0;
      mockFrom.mockImplementation(() => {
        ordersCallCount++;
        if (ordersCallCount === 1) {
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({ data: validOrder, error: null }),
              }),
            }),
          };
        }
        return {
          update: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              is: rollbackIs,
            }),
          }),
        };
      });
      mockRpc.mockResolvedValue({ data: true, error: null });

      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({ status: 'confirmed' }), // missing id/order_id
      });

      await expect(service.createOrder('order-1')).rejects.toThrow(BadGatewayException);
      expect(rollbackIs).toHaveBeenCalledWith('biteship_order_id', null);
    });

    it('should await auditService.log when caller is provided', async () => {
      mockOrderFetch(validOrder);
      mockRpc.mockResolvedValue({ data: true, error: null });

      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          id: 'BS-123',
          status: 'confirmed',
          courier: { waybill_id: 'AWB-1' },
        }),
      });

      await service.createOrder('order-1', { id: 'admin-1', email: 'a@b.com', role: 'admin' });
      expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({
        user_id: 'admin-1',
        entity_id: 'order-1',
        action: 'update_order_status',
      }));
    });
  });

  // ───── handleWebhook ─────

  describe('handleWebhook', () => {
    it('should return active message for empty payload', async () => {
      const result = await service.handleWebhook({} as any);
      expect(result.success).toBe(true);
      expect(result.message).toContain('active');
    });

    it('should acknowledge webhook with missing required fields', async () => {
      const result = await service.handleWebhook({ order_id: '', status: '' } as any);
      expect(result.success).toBe(true);
      expect(result.message).toContain('missing');
    });

    it('should process valid delivery webhook', async () => {
      let callCount = 0;
      mockFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          // find order by biteship_order_id
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({ data: { id: 'order-1' }, error: null }),
              }),
            }),
          };
        }
        // update order
        return {
          update: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              not: jest.fn().mockReturnValue({
                select: jest.fn().mockResolvedValue({ data: [{ id: 'order-1' }], error: null }),
              }),
            }),
          }),
        };
      });

      const result = await service.handleWebhook({
        order_id: 'BS-123',
        status: 'delivered',
        waybill_id: 'AWB-1',
      } as any);

      expect(result.success).toBe(true);
      expect(result.status).toBe('delivered');
    });

    it('should return "Order not found" when no matching order in DB', async () => {
      mockFrom.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      });

      const result = await service.handleWebhook({
        order_id: 'BS-unknown',
        status: 'delivered',
      } as any);

      expect(result.message).toContain('not found');
    });

    it('should return idempotent response when order already terminal (delivered)', async () => {
      let callCount = 0;
      mockFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({ data: { id: 'order-1' }, error: null }),
              }),
            }),
          };
        }
        return {
          update: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              not: jest.fn().mockReturnValue({
                select: jest.fn().mockResolvedValue({ data: [], error: null }),
              }),
            }),
          }),
        };
      });

      const result = await service.handleWebhook({
        order_id: 'BS-123',
        status: 'delivered',
      } as any);

      expect(result.success).toBe(true);
      expect(result.message).toContain('terminal');
    });

    it('should return unmapped status message for unknown Biteship status', async () => {
      mockFrom.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            maybeSingle: jest.fn().mockResolvedValue({ data: { id: 'order-1' }, error: null }),
          }),
        }),
      });

      const result = await service.handleWebhook({
        order_id: 'BS-123',
        status: 'some_unknown_status',
      } as any);

      expect(result.message).toContain('unmapped');
    });

    it('should map "confirmed" status to "shipped"', async () => {
      let callCount = 0;
      mockFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({ data: { id: 'order-1' }, error: null }),
              }),
            }),
          };
        }
        return {
          update: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              not: jest.fn().mockReturnValue({
                select: jest.fn().mockResolvedValue({ data: [{ id: 'order-1' }], error: null }),
              }),
            }),
          }),
        };
      });

      const result = await service.handleWebhook({
        order_id: 'BS-123',
        status: 'confirmed',
      } as any);

      expect(result.status).toBe('shipped');
    });

    it('should extract courier_waybill_id from Biteship webhook payload', async () => {
      let callCount = 0;
      mockFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({ data: { id: 'o1' }, error: null }),
              }),
            }),
          };
        }
        return {
          update: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              not: jest.fn().mockReturnValue({
                select: jest.fn().mockResolvedValue({ data: [{ id: 'o1' }], error: null }),
              }),
            }),
          }),
        };
      });

      const result = await service.handleWebhook({
        event: 'order.status',
        order_id: 'BS-123',
        status: 'delivered',
        courier_waybill_id: 'JNE-WAYBILL-999',
      } as any);

      expect(result.status).toBe('delivered');
      expect(result.tracking_number).toBe('JNE-WAYBILL-999');
    });

    it('should verify webhook payload via Biteship API and prefer authoritative API waybill over payload', async () => {
      mockFrom.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            maybeSingle: jest.fn().mockResolvedValue({ data: { id: 'order-1' }, error: null }),
          }),
        }),
      });

      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          success: true,
          status: 'delivered',
          courier: { waybill_id: 'API-WAYBILL-777' },
        }),
      });

      const verified = await service.verifyWebhookViaApi({
        order_id: 'BS-123',
        status: 'picked',
        courier_waybill_id: 'SPOOFED-WAYBILL',
        waybill_id: 'SPOOFED-WAYBILL-2',
      });

      expect(verified.status).toBe('delivered');
      expect(verified.courier_waybill_id).toBe('API-WAYBILL-777');
      expect(verified.waybill_id).toBeUndefined();
    });

    it('should reject verifyWebhookViaApi without calling Biteship API if order_id does not exist locally', async () => {
      mockFrom.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      });

      await expect(
        service.verifyWebhookViaApi({ order_id: 'BS-UNKNOWN', status: 'delivered' }),
      ).rejects.toThrow(ForbiddenException);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('should reject path-traversal or malformed order_id in verifyWebhookViaApi without hitting DB or API', async () => {
      for (const badId of ['../secret', 'BS/123', 'BS?x=1', 'BS#frag', 'a'.repeat(101)]) {
        mockFrom.mockClear();
        await expect(
          service.verifyWebhookViaApi({ order_id: badId, status: 'delivered' }),
        ).rejects.toThrow(ForbiddenException);
        expect(mockFrom).not.toHaveBeenCalled();
        expect(global.fetch).not.toHaveBeenCalled();
      }
    });
  });

  // ───── trackPackage ─────

  describe('trackPackage', () => {
    it('should return tracking history for valid resi', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          success: true,
          history: [
            { note: 'Package received', status: 'picked', updated_at: '2026-01-01T10:00:00Z' },
            { note: 'In transit', status: 'in_transit', updated_at: '2026-01-02T10:00:00Z' },
          ],
        }),
      });

      const result = await service.trackPackage('AWB123', 'jne');

      expect(result.success).toBe(true);
      expect(result.history).toHaveLength(2);
    });

    it('should throw NotFoundException when tracking not found', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        json: jest.fn().mockResolvedValue({ success: false, error: 'Not found' }),
      });

      await expect(service.trackPackage('BADAWB', 'jne')).rejects.toThrow(NotFoundException);
    });

    it('should throw BadGatewayException on timeout', async () => {
      const abortError = new DOMException('signal timed out', 'AbortError');
      (global.fetch as jest.Mock).mockRejectedValue(abortError);

      await expect(service.trackPackage('AWB123', 'jne')).rejects.toThrow(BadGatewayException);
    });

    it('should check ownership and deny non-owner non-admin user', async () => {
      // Owner check: no match
      let callCount = 0;
      mockFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          // orders check
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
                }),
              }),
            }),
          };
        }
        // admin check
        return {
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              maybeSingle: jest.fn().mockResolvedValue({ data: { role: 'user' }, error: null }),
            }),
          }),
        };
      });

      await expect(service.trackPackage('AWB123', 'jne', 'user-999')).rejects.toThrow(ForbiddenException);
    });

    it('should allow admin to track any package', async () => {
      let callCount = 0;
      mockFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
                }),
              }),
            }),
          };
        }
        return {
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              maybeSingle: jest.fn().mockResolvedValue({ data: { role: 'admin' }, error: null }),
            }),
          }),
        };
      });

      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({ success: true, history: [] }),
      });

      const result = await service.trackPackage('AWB123', 'jne', 'admin-user');
      expect(result.success).toBe(true);
    });

    it('should default courier to jne when not provided', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({ success: true, history: [] }),
      });

      await service.trackPackage('AWB123');

      const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
      expect(url).toContain('/couriers/jne');
    });

    it.each([
      ['J&T Express', '/couriers/jnt'],
      ['Si Cepat', '/couriers/sicepat'],
      ['Ninja Xpress', '/couriers/ninja'],
      ['JNE-REG', '/couriers/jne'],
      ['AnterAja', '/couriers/anteraja'],
    ])('should normalize courier "%s" using getCourierCompany -> %s', async (courierInput, expectedPath) => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({ success: true, history: [] }),
      });

      await service.trackPackage('AWB123', courierInput);
      const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
      expect(url).toContain(expectedPath);
    });

    it('should reject invalid, path-traversal, or control-char resi before calling Biteship API', async () => {
      for (const badResi of ['', '   ', '../etc', 'AWB/123', 'AWB\\123', 'AWB?x=1', 'AWB#frag', 'AWB 123', 'A'.repeat(101)]) {
        await expect(service.trackPackage(badResi, 'jne')).rejects.toThrow(BadRequestException);
      }
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('should throw BadGatewayException on non-JSON tracking response or TimeoutError', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 502,
        json: jest.fn().mockRejectedValue(new SyntaxError('<html>502</html>')),
      });
      await expect(service.trackPackage('AWB123', 'jne')).rejects.toThrow(BadGatewayException);

      (global.fetch as jest.Mock).mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'));
      await expect(service.trackPackage('AWB123', 'jne')).rejects.toThrow(BadGatewayException);
    });
  });

  // ───── BiteshipController webhook verification ─────

  describe('BiteshipController.handleWebhook', () => {
    const SECRET = 'biteship-webhook-secret-xyz';

    function makeController(secret?: string) {
      const mockService = {
        verifyWebhookViaApi: jest.fn().mockImplementation(async (p) => p),
        handleWebhook: jest.fn().mockResolvedValue({ success: true }),
      };
      const mockConfig = {
        get: jest.fn((key: string) => (key === 'BITESHIP_WEBHOOK_SECRET' ? secret : undefined)),
      };
      const controller = new BiteshipController(
        mockService as unknown as BiteshipService,
        mockConfig as unknown as ConfigService,
      );
      return { controller, mockService };
    }

    it('accepts valid HMAC-SHA256 signature when BITESHIP_WEBHOOK_SECRET is configured', async () => {
      const { controller, mockService } = makeController(SECRET);
      const body = { order_id: 'BS-1', status: 'delivered' };
      const hmac = crypto.createHmac('sha256', SECRET).update(JSON.stringify(body), 'utf8').digest('hex');

      const res = await controller.handleWebhook(body, `sha256=${hmac}`);
      expect(res).toEqual({ success: true });
      expect(mockService.handleWebhook).toHaveBeenCalledWith(body);
      expect(mockService.verifyWebhookViaApi).not.toHaveBeenCalled();
    });

    it('rejects missing signature header when BITESHIP_WEBHOOK_SECRET is configured (no fallback bypass)', async () => {
      const { controller, mockService } = makeController(SECRET);
      await expect(
        controller.handleWebhook({ order_id: 'BS-1', status: 'delivered' }, undefined),
      ).rejects.toThrow(ForbiddenException);
      expect(mockService.verifyWebhookViaApi).not.toHaveBeenCalled();
    });

    it('rejects multibyte invalid signature cleanly with ForbiddenException', async () => {
      const { controller } = makeController(SECRET);
      await expect(
        controller.handleWebhook({ order_id: 'BS-1', status: 'delivered' }, 'é'.repeat(SECRET.length)),
      ).rejects.toThrow(ForbiddenException);
    });

    it('uses verifyWebhookViaApi only when BITESHIP_WEBHOOK_SECRET is not configured', async () => {
      const { controller, mockService } = makeController(undefined);
      const body = { order_id: 'BS-1', status: 'delivered' };
      await controller.handleWebhook(body, undefined);
      expect(mockService.verifyWebhookViaApi).toHaveBeenCalledWith(body);
    });
  });
});
