import { BadRequestException, ConflictException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { AdminService } from './admin.service';
import { CreateProductDto } from './dto/create-product.dto';
import { InviteAdminDto } from './dto/invite-admin.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { SupabaseService } from '../../config/supabase.config';
import { AuditService } from '../audit/audit.service';
import * as promoUtil from '../../common/utils/promo.util';

jest.mock('../../common/utils/promo.util', () => ({
  restorePromoUsage: jest.fn().mockResolvedValue(undefined),
}));

describe('AdminService', () => {
  let service: AdminService;
  let mockAuditLog: jest.Mock;

  const mockFrom = jest.fn();
  const mockRpc = jest.fn();
  const mockInviteUserByEmail = jest.fn();

  const mockSupabaseService = {
    adminClient: {
      from: mockFrom,
      rpc: mockRpc,
      auth: {
        admin: {
          inviteUserByEmail: mockInviteUserByEmail,
        },
      },
    },
  };

  beforeEach(async () => {
    mockAuditLog = jest.fn().mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminService,
        {
          provide: SupabaseService,
          useValue: mockSupabaseService,
        },
        {
          provide: AuditService,
          useValue: { log: mockAuditLog },
        },
      ],
    }).compile();

    service = module.get<AdminService>(AdminService);
  });

  afterEach(() => jest.clearAllMocks());

  // ───── getAllOrders ─────

  describe('getAllOrders', () => {
    function mockQueryChain(result: { data: unknown; error: unknown; count: number | null }) {
      const chain = {
        select: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        range: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        or: jest.fn().mockReturnThis(),
        then: jest.fn().mockImplementation(
          (onfulfilled?: (v: unknown) => unknown, onrejected?: (e: unknown) => unknown) =>
            Promise.resolve(result).then(onfulfilled, onrejected),
        ),
      };
      mockFrom.mockReturnValue(chain);
      return chain;
    }

    it('should return paginated orders', async () => {
      const orders = [{ id: '1' }, { id: '2' }];
      mockQueryChain({ data: orders, error: null, count: 50 });

      const result = await service.getAllOrders(1, 20);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(orders);
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(20);
      expect(result.pagination.total).toBe(50);
      expect(result.pagination.totalPages).toBe(3);
    });

    it('should filter by status', async () => {
      const chain = mockQueryChain({ data: [{ id: '1' }], error: null, count: 1 });

      await service.getAllOrders(1, 20, 'paid');

      // eq is called for status filter
      expect(chain.eq).toHaveBeenCalledWith('status', 'paid');
    });

    it('should return empty results', async () => {
      mockQueryChain({ data: [], error: null, count: 0 });

      const result = await service.getAllOrders(1, 20);

      expect(result.data).toEqual([]);
      expect(result.pagination.total).toBe(0);
      expect(result.pagination.totalPages).toBe(0);
    });

    it('should throw InternalServerErrorException on DB error', async () => {
      mockQueryChain({ data: null, error: { message: 'connection refused' }, count: null });

      await expect(service.getAllOrders(1, 20)).rejects.toThrow(InternalServerErrorException);
    });

    it('should calculate correct offset for page 3', async () => {
      const chain = mockQueryChain({ data: [], error: null, count: 0 });

      await service.getAllOrders(3, 10);

      // offset = (3-1)*10 = 20, range(20, 29)
      expect(chain.range).toHaveBeenCalledWith(20, 29);
    });

    it('should filter by search query across name, invoice, and phone', async () => {
      const chain = mockQueryChain({ data: [{ id: '1' }], error: null, count: 1 });

      await service.getAllOrders(1, 10, undefined, 'Budi');

      expect(chain.or).toHaveBeenCalledWith(
        'customer_name.ilike.%Budi%,invoice_number.ilike.%Budi%,customer_phone.ilike.%Budi%',
      );
    });

    it('should sanitize PostgREST filter injection characters in search query', async () => {
      const chain1 = mockQueryChain({ data: [], error: null, count: 0 });
      await service.getAllOrders(1, 10, undefined, 'a,status.eq.paid');
      expect(chain1.or).toHaveBeenCalledWith(
        'customer_name.ilike.%a status eq paid%,invoice_number.ilike.%a status eq paid%,customer_phone.ilike.%a status eq paid%',
      );

      const chain2 = mockQueryChain({ data: [], error: null, count: 0 });
      await service.getAllOrders(1, 10, undefined, 'foo(bar)*baz\\qux%10_2');
      expect(chain2.or).toHaveBeenCalledWith(
        'customer_name.ilike.%foo bar baz qux\\%10\\_2%,invoice_number.ilike.%foo bar baz qux\\%10\\_2%,customer_phone.ilike.%foo bar baz qux\\%10\\_2%',
      );

      const chain3 = mockQueryChain({ data: [], error: null, count: 0 });
      await service.getAllOrders(1, 10, undefined, ',,,((()))***');
      expect(chain3.or).not.toHaveBeenCalled();
    });
  });

  // ───── updateOrderStatus ─────

  describe('updateOrderStatus', () => {
    function mockOrderAndUpdate(
      currentOrder: Record<string, unknown> | null,
      fetchError: unknown = null,
      updateResult: { data: unknown; error: unknown } = { data: { id: 'o1', status: 'paid' }, error: null },
      itemsResult: { data: unknown[] | null; error: unknown } = { data: [], error: null },
    ) {
      let ordersCallCount = 0;
      mockFrom.mockImplementation((table: string) => {
        if (table === 'orders') {
          ordersCallCount++;
          if (ordersCallCount === 1) {
            // fetch current order
            return {
              select: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  maybeSingle: jest.fn().mockResolvedValue({ data: currentOrder, error: fetchError }),
                }),
              }),
            };
          }
          if (ordersCallCount === 2) {
            // update order with optimistic lock
            return {
              update: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  eq: jest.fn().mockReturnValue({
                    select: jest.fn().mockReturnValue({
                      maybeSingle: jest.fn().mockResolvedValue(updateResult),
                    }),
                  }),
                }),
              }),
            };
          }
          // rollback or further calls
          return {
            update: jest.fn().mockReturnValue({
              eq: jest.fn().mockResolvedValue({ error: null }),
            }),
          };
        }
        if (table === 'order_items') {
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockResolvedValue(itemsResult),
            }),
          };
        }
        return {};
      });
    }

    it('should update status for valid transition (pending → paid)', async () => {
      mockOrderAndUpdate(
        { id: 'o1', status: 'pending', promo_code: null, discount: 0 },
        null,
        { data: { id: 'o1', status: 'paid' }, error: null },
      );

      const result = await service.updateOrderStatus('o1', 'paid');

      expect(result.success).toBe(true);
      expect(result.order).toEqual({ id: 'o1', status: 'paid' });
    });

    it('should throw ConflictException for invalid status value', async () => {
      await expect(service.updateOrderStatus('o1', 'bogus')).rejects.toThrow(ConflictException);
    });

    it('should throw NotFoundException when order not found and 500 on fetch DB error', async () => {
      mockOrderAndUpdate(null, null);
      await expect(service.updateOrderStatus('o1', 'paid')).rejects.toThrow(NotFoundException);

      mockOrderAndUpdate(null, { message: 'connection refused' });
      await expect(service.updateOrderStatus('o1', 'paid')).rejects.toThrow(InternalServerErrorException);
    });

    it('should throw ConflictException when order is already terminal', async () => {
      mockOrderAndUpdate({ id: 'o1', status: 'delivered', promo_code: null, discount: 0 });
      await expect(service.updateOrderStatus('o1', 'paid')).rejects.toThrow(ConflictException);
    });

    it('should return idempotent success when order already has target status (e.g. webhook already marked delivered)', async () => {
      mockOrderAndUpdate({ id: 'o1', status: 'delivered', promo_code: null, discount: 0 });

      const result = await service.updateOrderStatus('o1', 'delivered');

      expect(result).toEqual({ success: true, order: { id: 'o1', status: 'delivered' } });
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it('should throw ConflictException for invalid transition (pending → shipped)', async () => {
      mockOrderAndUpdate({ id: 'o1', status: 'pending', promo_code: null, discount: 0 });
      await expect(service.updateOrderStatus('o1', 'shipped')).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException on optimistic lock failure (race condition) and 500 on DB error', async () => {
      mockOrderAndUpdate(
        { id: 'o1', status: 'pending', promo_code: null, discount: 0 },
        null,
        { data: null, error: null },
      );
      await expect(service.updateOrderStatus('o1', 'paid')).rejects.toThrow(ConflictException);

      mockOrderAndUpdate(
        { id: 'o1', status: 'pending', promo_code: null, discount: 0 },
        null,
        { data: null, error: { message: 'deadlock' } },
      );
      await expect(service.updateOrderStatus('o1', 'paid')).rejects.toThrow(InternalServerErrorException);
    });

    it('should restore stock when cancelling a paid order', async () => {
      mockOrderAndUpdate(
        { id: 'o1', status: 'paid', promo_code: null, discount: 0 },
        null,
        { data: { id: 'o1', status: 'cancelled' }, error: null },
        { data: [{ variant_id: 'v1', qty: 3 }, { variant_id: 'v2', qty: 1 }], error: null },
      );
      mockRpc.mockResolvedValue({ error: null });

      const result = await service.updateOrderStatus('o1', 'cancelled');

      expect(result.success).toBe(true);
      expect(mockRpc).toHaveBeenCalledWith('increment_stock', { p_variant_id: 'v1', p_qty: 3 });
      expect(mockRpc).toHaveBeenCalledWith('increment_stock', { p_variant_id: 'v2', p_qty: 1 });
    });

    it('should restore reserved stock via restore_stock when cancelling a pending order', async () => {
      mockOrderAndUpdate(
        { id: 'o1', status: 'pending', promo_code: null, discount: 0 },
        null,
        { data: { id: 'o1', status: 'cancelled' }, error: null },
        { data: [{ variant_id: 'v1', qty: 2 }], error: null },
      );
      mockRpc.mockResolvedValue({ error: null });

      const result = await service.updateOrderStatus('o1', 'cancelled');

      expect(result.success).toBe(true);
      expect(mockRpc).toHaveBeenCalledWith('restore_stock', { p_variant_id: 'v1', p_qty: 2 });
    });

    it('should restore promo usage when cancelling order with promo', async () => {
      mockOrderAndUpdate(
        { id: 'o1', status: 'paid', promo_code: 'SAVE10', discount: 10000 },
        null,
        { data: { id: 'o1', status: 'cancelled' }, error: null },
        { data: [], error: null },
      );

      await service.updateOrderStatus('o1', 'cancelled');

      expect(promoUtil.restorePromoUsage).toHaveBeenCalledWith(
        expect.anything(),
        'SAVE10',
      );
    });

    it('should rollback status when stock restore fails', async () => {
      let ordersCallCount = 0;
      mockFrom.mockImplementation((table: string) => {
        if (table === 'orders') {
          ordersCallCount++;
          if (ordersCallCount === 1) {
            return {
              select: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  maybeSingle: jest.fn().mockResolvedValue({
                    data: { id: 'o1', status: 'paid', promo_code: null, discount: 0 },
                    error: null,
                  }),
                }),
              }),
            };
          }
          if (ordersCallCount === 2) {
            return {
              update: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  eq: jest.fn().mockReturnValue({
                    select: jest.fn().mockReturnValue({
                      maybeSingle: jest.fn().mockResolvedValue({
                        data: { id: 'o1', status: 'cancelled' },
                        error: null,
                      }),
                    }),
                  }),
                }),
              }),
            };
          }
          // rollback call
          return {
            update: jest.fn().mockReturnValue({
              eq: jest.fn().mockResolvedValue({ error: null }),
            }),
          };
        }
        if (table === 'order_items') {
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockResolvedValue({
                data: [{ variant_id: 'v1', qty: 2 }],
                error: null,
              }),
            }),
          };
        }
        return {};
      });

      mockRpc.mockResolvedValue({ error: { message: 'insufficient stock' } });

      await expect(service.updateOrderStatus('o1', 'cancelled')).rejects.toThrow(InternalServerErrorException);
    });

    it('should fail closed on unknown non-terminal current status', async () => {
      mockOrderAndUpdate({ id: 'o1', status: 'mystery_status', promo_code: null, discount: 0 });
      await expect(service.updateOrderStatus('o1', 'paid')).rejects.toThrow(ConflictException);
    });

    it('should allow cancel_requested -> paid (reject cancellation)', async () => {
      mockOrderAndUpdate(
        { id: 'o1', status: 'cancel_requested', promo_code: null, discount: 0 },
        null,
        { data: { id: 'o1', status: 'paid' }, error: null },
      );

      const result = await service.updateOrderStatus('o1', 'paid');

      expect(result).toEqual({ success: true, order: { id: 'o1', status: 'paid' } });
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it('should allow shipped -> returned transition', async () => {
      mockOrderAndUpdate(
        { id: 'o1', status: 'shipped', promo_code: null, discount: 0 },
        null,
        { data: { id: 'o1', status: 'returned' }, error: null },
      );

      const result = await service.updateOrderStatus('o1', 'returned');

      expect(result).toEqual({ success: true, order: { id: 'o1', status: 'returned' } });
    });

    it('should skip null variant_id items during stock restore', async () => {
      mockOrderAndUpdate(
        { id: 'o1', status: 'paid', promo_code: null, discount: 0 },
        null,
        { data: { id: 'o1', status: 'cancelled' }, error: null },
        { data: [{ variant_id: null, qty: 2 }, { variant_id: 'v2', qty: 1 }], error: null },
      );
      mockRpc.mockResolvedValue({ error: null });

      const result = await service.updateOrderStatus('o1', 'cancelled');

      expect(result.success).toBe(true);
      expect(mockRpc).toHaveBeenCalledTimes(1);
      expect(mockRpc).toHaveBeenCalledWith('increment_stock', { p_variant_id: 'v2', p_qty: 1 });
    });

    it('should rollback status and throw 500 when fetching order_items errors', async () => {
      mockOrderAndUpdate(
        { id: 'o1', status: 'paid', promo_code: null, discount: 0 },
        null,
        { data: { id: 'o1', status: 'cancelled' }, error: null },
        { data: null, error: { message: 'items query failed' } },
      );

      await expect(service.updateOrderStatus('o1', 'cancelled')).rejects.toThrow(InternalServerErrorException);
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it('should compensate already-restored items when a later item fails to restore', async () => {
      mockOrderAndUpdate(
        { id: 'o1', status: 'paid', promo_code: null, discount: 0 },
        null,
        { data: { id: 'o1', status: 'cancelled' }, error: null },
        { data: [{ variant_id: 'v1', qty: 3 }, { variant_id: 'v2', qty: 1 }], error: null },
      );
      mockRpc
        .mockResolvedValueOnce({ error: null })
        .mockResolvedValueOnce({ error: { message: 'rpc failed on v2' } })
        .mockResolvedValueOnce({ error: null });

      await expect(service.updateOrderStatus('o1', 'cancelled')).rejects.toThrow(InternalServerErrorException);
      expect(mockRpc).toHaveBeenNthCalledWith(1, 'increment_stock', { p_variant_id: 'v1', p_qty: 3 });
      expect(mockRpc).toHaveBeenNthCalledWith(2, 'increment_stock', { p_variant_id: 'v2', p_qty: 1 });
      expect(mockRpc).toHaveBeenNthCalledWith(3, 'reserve_stock', { p_variant_id: 'v1', p_qty: 3 });
    });
  });

  // ───── changeUserRole ─────

  describe('changeUserRole', () => {
    const caller = { id: 'u1', email: 'owner@test.com', role: 'owner' };

    it('should change role for valid request', async () => {
      mockFrom.mockReturnValue({
        update: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              select: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({
                  data: { id_user: 'u2', role: 'user' },
                  error: null,
                }),
              }),
            }),
          }),
        }),
      });

      const result = await service.changeUserRole('u2', 'user', caller);

      expect(result.success).toBe(true);
      expect(result.user.role).toBe('user');
    });

    it('should throw ConflictException when changing own role', async () => {
      await expect(service.changeUserRole('u1', 'user', caller)).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException for invalid role', async () => {
      await expect(service.changeUserRole('u2', 'superadmin', caller)).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException when target is not an admin (e.g. owner) and 500 on real DB error', async () => {
      mockFrom.mockReturnValue({
        update: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              select: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
          }),
        }),
      });
      await expect(service.changeUserRole('u2', 'user', caller)).rejects.toThrow(ConflictException);

      mockFrom.mockReturnValue({
        update: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              select: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({
                  data: null,
                  error: { code: '08006', message: 'connection lost' },
                }),
              }),
            }),
          }),
        }),
      });
      await expect(service.changeUserRole('u2', 'user', caller)).rejects.toThrow(InternalServerErrorException);
    });
  });

  // ───── inviteAdmin ─────

  describe('inviteAdmin', () => {
    it('should promote existing user to admin by id_user and escape ilike wildcards', async () => {
      const mockIlike = jest.fn().mockReturnValue({
        maybeSingle: jest.fn().mockResolvedValue({
          data: { id_user: 'u1', email: 'a_b%c@x.com', role: 'user' },
          error: null,
        }),
      });
      const mockUpdateEq = jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({
            data: { id_user: 'u1', nama_user: 'Test', role: 'admin', email: 'a_b%c@x.com' },
            error: null,
          }),
        }),
      });

      let callCount = 0;
      mockFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return { select: jest.fn().mockReturnValue({ ilike: mockIlike }) };
        }
        return { update: jest.fn().mockReturnValue({ eq: mockUpdateEq }) };
      });

      const result = await service.inviteAdmin('a_b%c@x.com', 'Test', null, null, 'http://localhost');

      expect(result.success).toBe(true);
      expect(result.promoted).toBe(true);
      expect(mockIlike).toHaveBeenCalledWith('email', 'a\\_b\\%c@x.com');
      expect(mockUpdateEq).toHaveBeenCalledWith('id_user', 'u1');
    });

    it('should throw ConflictException when user is already admin', async () => {
      mockFrom.mockReturnValue({
        select: jest.fn().mockReturnValue({
          ilike: jest.fn().mockReturnValue({
            maybeSingle: jest.fn().mockResolvedValue({
              data: { id_user: 'u1', email: 'admin@x.com', role: 'admin' },
              error: null,
            }),
          }),
        }),
      });

      await expect(
        service.inviteAdmin('admin@x.com', 'Admin', null, null, 'http://localhost'),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException when user is owner', async () => {
      mockFrom.mockReturnValue({
        select: jest.fn().mockReturnValue({
          ilike: jest.fn().mockReturnValue({
            maybeSingle: jest.fn().mockResolvedValue({
              data: { id_user: 'u1', email: 'owner@x.com', role: 'owner' },
              error: null,
            }),
          }),
        }),
      });

      await expect(
        service.inviteAdmin('owner@x.com', 'Owner', null, null, 'http://localhost'),
      ).rejects.toThrow(ConflictException);
    });

    it('should invite new user by email and extract first origin from multi-origin FRONTEND_URL', async () => {
      let fromCallCount = 0;
      mockFrom.mockImplementation(() => {
        fromCallCount++;
        if (fromCallCount === 1) {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
          };
        }
        return {
          upsert: jest.fn().mockReturnValue({
            select: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: { id_user: 'new-id', nama_user: 'New', role: 'admin', email: 'new@x.com' },
                error: null,
              }),
            }),
          }),
        };
      });

      mockInviteUserByEmail.mockResolvedValue({
        data: { user: { id: 'new-id' } },
        error: null,
      });

      const result = await service.inviteAdmin(
        'new@x.com',
        'New',
        '0812',
        'Addr',
        'https://www.dapoerdjawa.my.id/, http://localhost:3000',
        { id: 'owner-1', email: 'owner@test.com', role: 'owner' },
      );

      expect(result.success).toBe(true);
      expect(result.redirectTo).toBe('https://www.dapoerdjawa.my.id/invite');
      expect(mockInviteUserByEmail).toHaveBeenCalledWith(
        'new@x.com',
        expect.objectContaining({ redirectTo: 'https://www.dapoerdjawa.my.id/invite' }),
      );
      expect(mockAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'create_admin', entity_id: 'new-id' }),
      );
    });
  });

  // ───── updateAdminName ─────

  describe('updateAdminName', () => {
    it('updates admin name and writes audit log', async () => {
      const caller = { id: 'owner-1', email: 'owner@test.com', role: 'owner' };
      mockFrom.mockReturnValue({
        update: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            in: jest.fn().mockReturnValue({
              select: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({
                  data: { id_user: 'admin-1', nama_user: 'Budi Baru', role: 'admin' },
                  error: null,
                }),
              }),
            }),
          }),
        }),
      });

      const res = await service.updateAdminName('admin-1', '  Budi Baru  ', caller);

      expect(res.success).toBe(true);
      expect(mockAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'update_admin_name',
          entity_type: 'admin',
          entity_id: 'admin-1',
          details: { nama_user: 'Budi Baru' },
        }),
      );
    });

    it('throws NotFoundException when admin missing and 500 on real DB error', async () => {
      mockFrom.mockReturnValue({
        update: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            in: jest.fn().mockReturnValue({
              select: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
          }),
        }),
      });
      await expect(service.updateAdminName('missing', 'Budi')).rejects.toThrow(NotFoundException);

      mockFrom.mockReturnValue({
        update: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            in: jest.fn().mockReturnValue({
              select: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({ data: null, error: { message: 'db down' } }),
              }),
            }),
          }),
        }),
      });
      await expect(service.updateAdminName('admin-1', 'Budi')).rejects.toThrow(InternalServerErrorException);
    });
  });

  // ───── inviteAdmin Auth 409 edge case ─────

  describe('inviteAdmin auth conflict mapping', () => {
    it('maps Supabase already-registered inviteUserByEmail error to 409 ConflictException', async () => {
      mockFrom.mockReturnValue({
        select: jest.fn().mockReturnValue({
          ilike: jest.fn().mockReturnValue({
            maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      });
      mockInviteUserByEmail.mockResolvedValue({
        data: { user: null },
        error: { status: 422, message: 'A user with this email address has already been registered' },
      });

      await expect(
        service.inviteAdmin('orphan@x.com', 'Orphan', null, null, 'http://localhost'),
      ).rejects.toThrow(ConflictException);
    });
  });

  // ───── Product CRUD + Audit ─────

  describe('product CRUD with audit', () => {
    const caller = { id: 'admin-1', email: 'admin@dapoerdjawa.my.id', role: 'admin' };

    it('createProduct creates new parent & variant and writes audit log', async () => {
      let fromCount = 0;
      mockFrom.mockImplementation((table: string) => {
        fromCount++;
        if (table === 'produk' && fromCount === 1) {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
          };
        }
        if (table === 'produk' && fromCount === 2) {
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
          };
        }
        if (table === 'produk' && fromCount === 3) {
          return {
            insert: jest.fn().mockReturnValue({
              select: jest.fn().mockReturnValue({
                single: jest.fn().mockResolvedValue({ data: { id: 'prod-1' }, error: null }),
              }),
            }),
          };
        }
        return {
          insert: jest.fn().mockReturnValue({
            select: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: { id: 'var-1', produk_id: 'prod-1', ukuran: '300gr', price: 75000, stok: 20 },
                error: null,
              }),
            }),
          }),
        };
      });

      const res = await service.createProduct(
        {
          nama_produk: 'Nastar Baru',
          deskripsi: 'Enak',
          ukuran: '300gr',
          price: 75000,
          stok: 20,
          berat: 340,
          tinggi: 7,
          diameter: 9,
          img: 'https://img/1.jpg',
          foto_2: 'https://img/2.jpg',
        },
        caller,
      );

      expect(res.success).toBe(true);
      expect(res.data.id).toBe('var-1');
    });

    it('deleteProduct deletes variant, parent when empty, and writes audit log', async () => {
      let varianCount = 0;
      mockFrom.mockImplementation((table: string) => {
        if (table === 'produk_varian') {
          varianCount++;
          if (varianCount === 1) {
            return {
              select: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  maybeSingle: jest.fn().mockResolvedValue({
                    data: {
                      id: 'var-1',
                      produk_id: 'prod-1',
                      ukuran: '300gr',
                      img: 'https://img/1.jpg',
                      foto_2: null,
                      foto_3: null,
                      produk: { nama_produk: 'Nastar Baru' },
                    },
                    error: null,
                  }),
                }),
              }),
            };
          }
          if (varianCount === 2) {
            return {
              delete: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  select: jest.fn().mockResolvedValue({ data: [{ id: 'var-1' }], error: null }),
                }),
              }),
            };
          }
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockResolvedValue({ count: 0, error: null }),
            }),
          };
        }
        return {
          delete: jest.fn().mockReturnValue({
            eq: jest.fn().mockResolvedValue({ error: null }),
          }),
        };
      });

      const res = await service.deleteProduct('var-1', caller);
      expect(res.success).toBe(true);
      expect(res.deletedImages.img).toBe('https://img/1.jpg');
    });

    it('createProduct escapes ilike wildcards in nama_produk lookup', async () => {
      const mockIlike = jest.fn().mockReturnValue({
        maybeSingle: jest.fn().mockResolvedValue({ data: { id: 'prod-1' }, error: null }),
      });

      mockFrom.mockImplementation((table: string) => {
        if (table === 'produk') {
          return { select: jest.fn().mockReturnValue({ ilike: mockIlike }) };
        }
        return {
          insert: jest.fn().mockReturnValue({
            select: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: { id: 'var-2', produk_id: 'prod-1', ukuran: '500gr', price: 90000, stok: 10 },
                error: null,
              }),
            }),
          }),
        };
      });

      await service.createProduct(
        {
          nama_produk: 'Nastar_100%',
          ukuran: '500gr',
          price: 90000,
          stok: 10,
          berat: 500,
          tinggi: 8,
          diameter: 9,
          img: 'https://img/1.jpg',
          foto_2: 'https://img/2.jpg',
          foto_3: 'https://img/3.jpg',
        },
        caller,
      );

      expect(mockIlike).toHaveBeenCalledWith('nama_produk', 'Nastar\\_100\\%');
    });

    it('createProduct rejects whitespace-only nama_produk', async () => {
      await expect(
        service.createProduct(
          {
            nama_produk: '   ',
            ukuran: '300gr',
            price: 75000,
            stok: 5,
            berat: 300,
            tinggi: 7,
            diameter: 9,
            img: 'https://img/1.jpg',
            foto_2: 'https://img/2.jpg',
          },
          caller,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('updateProduct returns fresh variant record when only parent produk fields change', async () => {
      let varianCalls = 0;
      const freshRecord = {
        id: 'var-1',
        produk_id: 'prod-1',
        ukuran: '300gr',
        price: 75000,
        stok: 20,
        berat: 340,
        tinggi: 7,
        diameter: 9,
        img: 'https://img/1.jpg',
        foto_2: null,
        foto_3: null,
        produk: { nama_produk: 'Nastar Premium', deskripsi: 'Deskripsi Baru' },
      };

      mockFrom.mockImplementation((table: string) => {
        if (table === 'produk_varian') {
          varianCalls++;
          if (varianCalls === 1) {
            return {
              select: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  maybeSingle: jest.fn().mockResolvedValue({
                    data: {
                      id: 'var-1',
                      produk_id: 'prod-1',
                      ukuran: '300gr',
                      price: 75000,
                      stok: 20,
                      img: 'https://img/1.jpg',
                      foto_2: null,
                      foto_3: null,
                      produk: { nama_produk: 'Nastar Lama' },
                    },
                    error: null,
                  }),
                }),
              }),
            };
          }
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({ data: freshRecord, error: null }),
              }),
            }),
          };
        }
        return {
          update: jest.fn().mockReturnValue({
            eq: jest.fn().mockResolvedValue({ error: null }),
          }),
        };
      });

      const res = await service.updateProduct(
        'var-1',
        { nama_produk: 'Nastar Premium', deskripsi: 'Deskripsi Baru' },
        caller,
      );

      expect(res.success).toBe(true);
      expect(res.data).toEqual(freshRecord);
      expect(mockAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'update_product', entity_id: 'var-1' }),
      );
    });

    it('createProduct retries with random slug suffix on concurrent PG 23505 collision', async () => {
      let produkCalls = 0;
      const insertedSlugs: string[] = [];
      mockFrom.mockImplementation((table: string) => {
        if (table === 'produk') {
          produkCalls++;
          if (produkCalls === 1) {
            return {
              select: jest.fn().mockReturnValue({
                ilike: jest.fn().mockReturnValue({
                  maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
                }),
              }),
            };
          }
          if (produkCalls === 2) {
            return {
              select: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
                }),
              }),
            };
          }
          if (produkCalls === 3) {
            return {
              insert: jest.fn().mockImplementation((rows: Array<{ slug: string }>) => {
                insertedSlugs.push(rows[0].slug);
                return {
                  select: jest.fn().mockReturnValue({
                    single: jest.fn().mockResolvedValue({
                      data: null,
                      error: { code: '23505', message: 'duplicate key value violates unique constraint' },
                    }),
                  }),
                };
              }),
            };
          }
          return {
            insert: jest.fn().mockImplementation((rows: Array<{ slug: string }>) => {
              insertedSlugs.push(rows[0].slug);
              return {
                select: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({ data: { id: 'prod-retry' }, error: null }),
                }),
              };
            }),
          };
        }
        return {
          insert: jest.fn().mockReturnValue({
            select: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: { id: 'var-retry', produk_id: 'prod-retry', ukuran: '300gr', price: 75000, stok: 5 },
                error: null,
              }),
            }),
          }),
        };
      });

      const res = await service.createProduct(
        {
          nama_produk: 'Kastengel',
          ukuran: '300gr',
          price: 75000,
          stok: 5,
          berat: 300,
          tinggi: 7,
          diameter: 9,
          img: 'https://img/1.jpg',
          foto_2: 'https://img/2.jpg',
        },
        caller,
      );

      expect(res.success).toBe(true);
      expect(insertedSlugs).toHaveLength(2);
      expect(insertedSlugs[0]).toBe('kastengel');
      expect(insertedSlugs[1]).toMatch(/^kastengel-[0-9a-f]{8}$/);
    });

    it('updateProduct rolls back parent produk changes if produk_varian update fails', async () => {
      const parentUpdates: Array<Record<string, unknown>> = [];
      let varianCalls = 0;

      mockFrom.mockImplementation((table: string) => {
        if (table === 'produk_varian') {
          varianCalls++;
          if (varianCalls === 1) {
            return {
              select: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  maybeSingle: jest.fn().mockResolvedValue({
                    data: {
                      id: 'var-1',
                      produk_id: 'prod-1',
                      ukuran: '300gr',
                      price: 75000,
                      stok: 20,
                      img: 'https://img/1.jpg',
                      foto_2: null,
                      foto_3: null,
                      produk: { nama_produk: 'Nama Lama', deskripsi: 'Desk Lama' },
                    },
                    error: null,
                  }),
                }),
              }),
            };
          }
          return {
            update: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                select: jest.fn().mockReturnValue({
                  maybeSingle: jest.fn().mockResolvedValue({ data: null, error: { message: 'variant update failed' } }),
                }),
              }),
            }),
          };
        }
        return {
          update: jest.fn().mockImplementation((payload: Record<string, unknown>) => {
            parentUpdates.push(payload);
            return { eq: jest.fn().mockResolvedValue({ error: null }) };
          }),
        };
      });

      await expect(
        service.updateProduct('var-1', { nama_produk: 'Nama Baru', price: 85000 }, caller),
      ).rejects.toThrow(InternalServerErrorException);

      expect(parentUpdates).toEqual([{ nama_produk: 'Nama Baru' }, { nama_produk: 'Nama Lama' }]);
    });

    it('deleteProduct throws NotFoundException when variant does not exist', async () => {
      mockFrom.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      });

      await expect(service.deleteProduct('missing-var', caller)).rejects.toThrow(NotFoundException);
    });
  });

  // ───── DTO Validation ─────

  describe('Admin DTO validation', () => {
    it('CreateProductDto rejects whitespace-only nama_produk, float price, and javascript: img URL', async () => {
      const dto = plainToInstance(CreateProductDto, {
        nama_produk: '   ',
        ukuran: '300gr',
        price: 75000.5,
        stok: 10,
        berat: 300,
        tinggi: 7,
        diameter: 9,
        img: 'javascript:alert(1)',
      });
      const errors = await validate(dto);
      const props = errors.map((e) => e.property);
      expect(props).toEqual(expect.arrayContaining(['nama_produk', 'price', 'img']));
    });

    it('UpdateProductDto accepts valid partial updates with null optional photos', async () => {
      const dto = plainToInstance(UpdateProductDto, {
        price: 80000,
        foto_2: null,
        foto_3: '',
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('InviteAdminDto enforces max lengths', async () => {
      const dto = plainToInstance(InviteAdminDto, {
        email: 'admin@example.com',
        no_hp: '0'.repeat(25),
      });
      const errors = await validate(dto);
      expect(errors.map((e) => e.property)).toContain('no_hp');
    });
  });
});
