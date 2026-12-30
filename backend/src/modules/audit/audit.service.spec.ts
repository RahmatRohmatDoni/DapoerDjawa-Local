import { InternalServerErrorException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  let service: AuditService;
  let prisma: {
    auditLog: {
      create: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      auditLog: {
        create: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
      $transaction: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<AuditService>(AuditService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('log', () => {
    it('creates audit log entry with normalized fields and empty details default', async () => {
      prisma.auditLog.create.mockResolvedValue({ id: 'log-1' });

      await service.log({
        userId: 'u1',
        userEmail: 'owner@gmail.com',
        userRole: 'owner',
        action: 'create_promo',
        entityType: 'promo',
      });

      expect(prisma.auditLog.create).toHaveBeenCalledWith({
        data: {
          user_id: 'u1',
          user_email: 'owner@gmail.com',
          user_role: 'owner',
          action: 'create_promo',
          entity_type: 'promo',
          entity_id: null,
          details: {},
        },
      });
    });

    it('truncates oversized details safely and handles circular references', async () => {
      prisma.auditLog.create.mockResolvedValue({ id: 'log-2' });

      await service.log({
        userId: 'u1',
        userEmail: 'owner@gmail.com',
        userRole: 'owner',
        action: 'update_product',
        entityType: 'product',
        entityId: 'p1',
        details: { big: 'x'.repeat(10000) },
      });

      expect(prisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entity_id: 'p1',
          details: expect.objectContaining({ _truncated: true }),
        }),
      });

      const circular: Record<string, unknown> = {};
      circular.self = circular;
      await service.log({
        userId: 'u1',
        userEmail: 'owner@gmail.com',
        userRole: 'owner',
        action: 'update_product',
        entityType: 'product',
        details: circular,
      });

      expect(prisma.auditLog.create).toHaveBeenLastCalledWith({
        data: expect.objectContaining({
          details: { _unserializable: true },
        }),
      });
    });

    it('swallows Prisma errors without throwing', async () => {
      prisma.auditLog.create.mockRejectedValue(new Error('connection lost'));

      await expect(
        service.log({
          userId: 'u1',
          userEmail: 'owner@gmail.com',
          userRole: 'owner',
          action: 'delete_banner',
          entityType: 'banner',
        }),
      ).resolves.toBeUndefined();
    });
  });

  describe('getLogs', () => {
    it('returns paginated logs with defaults', async () => {
      const logs = [{ id: '1', action: 'create_product' }];
      prisma.$transaction.mockResolvedValue([logs, 120]);

      const result = await service.getLogs({});

      expect(prisma.auditLog.findMany).toHaveBeenCalledWith({
        where: undefined,
        orderBy: { created_at: 'desc' },
        skip: 0,
        take: 50,
      });
      expect(result).toEqual({
        data: logs,
        total: 120,
        page: 1,
        limit: 50,
        totalPages: 3,
      });
    });

    it('clamps invalid page/limit and caps limit at 100', async () => {
      prisma.$transaction.mockResolvedValue([[], 0]);
      const res1 = await service.getLogs({ page: -5, limit: -10 });
      expect(res1.page).toBe(1);
      expect(res1.limit).toBe(50);
      expect(res1.totalPages).toBe(1);

      prisma.$transaction.mockResolvedValue([[], 250]);
      const res2 = await service.getLogs({ page: 2, limit: 500 });
      expect(res2.page).toBe(2);
      expect(res2.limit).toBe(100);
      expect(res2.totalPages).toBe(3);
      expect(prisma.auditLog.findMany).toHaveBeenLastCalledWith({
        where: undefined,
        orderBy: { created_at: 'desc' },
        skip: 100,
        take: 100,
      });
    });

    it('filters by valid entity_type (case-insensitive) and rejects unknown entity types', async () => {
      prisma.$transaction.mockResolvedValue([[], 0]);
      await service.getLogs({ page: 1, limit: 20, entity_type: 'order' });
      expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { entity_type: 'order' } }),
      );

      await service.getLogs({ page: 1, limit: 20, entityType: ' Order ' });
      expect(prisma.auditLog.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: { entity_type: 'order' } }),
      );

      await expect(
        service.getLogs({ page: 1, limit: 20, entityType: 'invalid_drop' }),
      ).rejects.toThrow('entity_type tidak dikenal');
    });

    it('throws InternalServerErrorException on Prisma failure', async () => {
      prisma.$transaction.mockRejectedValue(new Error('db failed'));

      await expect(service.getLogs({ page: 1, limit: 20 })).rejects.toThrow(
        InternalServerErrorException,
      );
    });
  });
});
