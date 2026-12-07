import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { SupabaseService } from '../../config/supabase.config';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  let service: AuditService;
  let mockFrom: jest.Mock;

  beforeEach(async () => {
    mockFrom = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditService,
        {
          provide: SupabaseService,
          useValue: {
            adminClient: {
              from: mockFrom,
            },
          },
        },
      ],
    }).compile();

    service = module.get<AuditService>(AuditService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('log', () => {
    it('inserts audit log entry with defaults', async () => {
      const mockInsert = jest.fn().mockResolvedValue({ error: null });
      mockFrom.mockReturnValue({ insert: mockInsert });

      await service.log({
        user_id: 'u1',
        user_email: 'owner@test.com',
        user_role: 'owner',
        action: 'create_promo',
        entity_type: 'promo',
      });

      expect(mockFrom).toHaveBeenCalledWith('audit_logs');
      expect(mockInsert).toHaveBeenCalledWith({
        user_id: 'u1',
        user_email: 'owner@test.com',
        user_role: 'owner',
        action: 'create_promo',
        entity_type: 'promo',
        entity_id: null,
        details: {},
      });
    });

    it('does not throw when Supabase returns an insert error', async () => {
      mockFrom.mockReturnValue({
        insert: jest.fn().mockResolvedValue({ error: { message: 'db error' } }),
      });

      await expect(
        service.log({
          user_id: 'u1',
          user_email: 'owner@test.com',
          user_role: 'owner',
          action: 'delete_banner',
          entity_type: 'banner',
          entity_id: 'b1',
        }),
      ).resolves.toBeUndefined();
    });

    it('does not throw when Supabase rejects with an exception', async () => {
      mockFrom.mockReturnValue({
        insert: jest.fn().mockRejectedValue(new Error('network timeout')),
      });

      await expect(
        service.log({
          user_id: 'u1',
          user_email: 'owner@test.com',
          user_role: 'owner',
          action: 'delete_banner',
          entity_type: 'banner',
        }),
      ).resolves.toBeUndefined();
    });

    it('truncates oversized details safely and handles circular references', async () => {
      const mockInsert = jest.fn().mockResolvedValue({ error: null });
      mockFrom.mockReturnValue({ insert: mockInsert });

      await service.log({
        user_id: 'u1',
        user_email: 'owner@test.com',
        user_role: 'owner',
        action: 'update_product',
        entity_type: 'product',
        details: { big: 'x'.repeat(10000) },
      });

      expect(mockInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          details: expect.objectContaining({ _truncated: true }),
        }),
      );

      const circular: Record<string, unknown> = {};
      circular.self = circular;
      await service.log({
        user_id: 'u1',
        user_email: 'owner@test.com',
        user_role: 'owner',
        action: 'update_product',
        entity_type: 'product',
        details: circular,
      });

      expect(mockInsert).toHaveBeenLastCalledWith(
        expect.objectContaining({
          details: { _unserializable: true },
        }),
      );
    });
  });

  describe('getLogs', () => {
    function mockQueryChain(result: { data: unknown; error: unknown; count: number | null }) {
      const chain = {
        select: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        range: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        then: jest.fn().mockImplementation(
          (onfulfilled?: (v: unknown) => unknown, onrejected?: (e: unknown) => unknown) =>
            Promise.resolve(result).then(onfulfilled, onrejected),
        ),
      };
      mockFrom.mockReturnValue(chain);
      return chain;
    }

    it('returns paginated logs with defaults', async () => {
      const logs = [{ id: '1', action: 'create_product' }];
      const chain = mockQueryChain({ data: logs, error: null, count: 120 });

      const result = await service.getLogs({});

      expect(chain.range).toHaveBeenCalledWith(0, 49);
      expect(result).toEqual({
        data: logs,
        total: 120,
        page: 1,
        limit: 50,
        totalPages: 3,
      });
    });

    it('clamps negative/zero page and limit and caps limit at 100', async () => {
      const chain1 = mockQueryChain({ data: [], error: null, count: 0 });
      const res1 = await service.getLogs({ page: -5, limit: -10 });

      expect(chain1.range).toHaveBeenCalledWith(0, 0);
      expect(res1.page).toBe(1);
      expect(res1.limit).toBe(1);

      const chain2 = mockQueryChain({ data: [], error: null, count: 0 });
      const res2 = await service.getLogs({ page: 2, limit: 500 });

      expect(chain2.range).toHaveBeenCalledWith(100, 199);
      expect(res2.page).toBe(2);
      expect(res2.limit).toBe(100);
    });

    it('filters by normalized entity_type when valid', async () => {
      const chain = mockQueryChain({ data: [], error: null, count: 0 });

      await service.getLogs({ page: 1, limit: 20, entity_type: ' ORDER ' });

      expect(chain.eq).toHaveBeenCalledWith('entity_type', 'order');
    });

    it('throws BadRequestException for invalid entity_type', async () => {
      await expect(
        service.getLogs({ page: 1, limit: 20, entity_type: 'invalid_table;drop' }),
      ).rejects.toThrow(BadRequestException);
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it('throws InternalServerErrorException on Supabase error (never raw object)', async () => {
      mockQueryChain({ data: null, error: { message: 'relation missing', code: '42P01' }, count: null });

      await expect(service.getLogs({ page: 1, limit: 20 })).rejects.toThrow(InternalServerErrorException);
    });
  });
});
