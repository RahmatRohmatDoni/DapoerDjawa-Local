import { Logger } from '@nestjs/common';
import { restorePromoUsage } from './promo.util';

describe('restorePromoUsage', () => {
  let prisma: { promoCode: { updateMany: jest.Mock } };
  let logger: Logger;

  beforeEach(() => {
    prisma = {
      promoCode: {
        updateMany: jest.fn(),
      },
    };
    logger = {
      error: jest.fn(),
      warn: jest.fn(),
      log: jest.fn(),
    } as unknown as Logger;
  });

  it('decrements promo usage with trimmed uppercase code when used_count > 0', async () => {
    prisma.promoCode.updateMany.mockResolvedValue({ count: 1 });

    await restorePromoUsage(prisma as any, '  lebaran26  ', logger);

    expect(prisma.promoCode.updateMany).toHaveBeenCalledWith({
      where: {
        code: 'LEBARAN26',
        used_count: { gt: 0 },
      },
      data: {
        used_count: { decrement: 1 },
      },
    });
  });

  it('skips DB call when promo code is null, undefined, or whitespace-only', async () => {
    await restorePromoUsage(prisma as any, null, logger);
    await restorePromoUsage(prisma as any, undefined, logger);
    await restorePromoUsage(prisma as any, '   ', logger);

    expect(prisma.promoCode.updateMany).not.toHaveBeenCalled();
  });

  it('logs error without throwing when Prisma rejects', async () => {
    prisma.promoCode.updateMany.mockRejectedValue(new Error('deadlock detected'));

    await expect(restorePromoUsage(prisma as any, 'SAVE10', logger)).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('SAVE10'));
  });

  it('wraps decrement in SAVEPOINT / RELEASE SAVEPOINT on TransactionClient with $executeRawUnsafe', async () => {
    const tx = {
      promoCode: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      $executeRawUnsafe: jest.fn().mockResolvedValue(0),
    };

    await restorePromoUsage(tx as any, 'SAVE10', logger);

    expect(tx.$executeRawUnsafe).toHaveBeenNthCalledWith(1, 'SAVEPOINT sp_restore_promo');
    expect(tx.promoCode.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.$executeRawUnsafe).toHaveBeenNthCalledWith(2, 'RELEASE SAVEPOINT sp_restore_promo');
  });

  it('rolls back to savepoint on TransactionClient error to prevent PG 25P02 poisoning', async () => {
    const tx = {
      promoCode: { updateMany: jest.fn().mockRejectedValue(new Error('lock timeout')) },
      $executeRawUnsafe: jest.fn().mockResolvedValue(0),
    };

    await expect(restorePromoUsage(tx as any, 'SAVE10', logger)).resolves.toBeUndefined();

    expect(tx.$executeRawUnsafe).toHaveBeenNthCalledWith(1, 'SAVEPOINT sp_restore_promo');
    expect(tx.$executeRawUnsafe).toHaveBeenNthCalledWith(2, 'ROLLBACK TO SAVEPOINT sp_restore_promo');
    expect(tx.$executeRawUnsafe).toHaveBeenNthCalledWith(3, 'RELEASE SAVEPOINT sp_restore_promo');
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('SAVE10'));
  });

  it('does NOT issue SAVEPOINT when called on root PrismaService ($transaction present)', async () => {
    const rootPrisma = {
      $transaction: jest.fn(),
      $executeRawUnsafe: jest.fn(),
      promoCode: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };

    await restorePromoUsage(rootPrisma as any, 'SAVE10', logger);

    expect(rootPrisma.$executeRawUnsafe).not.toHaveBeenCalled();
    expect(rootPrisma.promoCode.updateMany).toHaveBeenCalledTimes(1);
  });
});
