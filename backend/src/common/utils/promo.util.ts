import { Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export type PrismaClientLike = PrismaService | Prisma.TransactionClient;

const SAVEPOINT_NAME = 'sp_restore_promo';

/**
 * Best-effort decrement of promo_codes.used_count when an order using a promo
 * is cancelled, expired, or rolled back. When running inside an interactive
 * Prisma transaction (TransactionClient), wraps the update in a PostgreSQL
 * SAVEPOINT so any DB error is rolled back to the savepoint without poisoning
 * the outer transaction (SQLSTATE 25P02).
 */
export async function restorePromoUsage(
  prisma: PrismaClientLike,
  promoCode: string | null | undefined,
  logger: Logger,
): Promise<void> {
  if (!promoCode) return;
  const code = promoCode.trim().toUpperCase();
  if (!code) return;

  const isTransactionClient =
    typeof (prisma as { $transaction?: unknown }).$transaction !== 'function';
  const rawExecutor = (
    prisma as { $executeRawUnsafe?: (query: string) => Promise<unknown> }
  ).$executeRawUnsafe;
  const useSavepoint = isTransactionClient && typeof rawExecutor === 'function';

  let savepointCreated = false;
  try {
    if (useSavepoint) {
      await rawExecutor.call(prisma, `SAVEPOINT ${SAVEPOINT_NAME}`);
      savepointCreated = true;
    }

    await prisma.promoCode.updateMany({
      where: {
        code,
        used_count: { gt: 0 },
      },
      data: {
        used_count: { decrement: 1 },
      },
    });

    if (savepointCreated && rawExecutor) {
      await rawExecutor.call(prisma, `RELEASE SAVEPOINT ${SAVEPOINT_NAME}`);
      savepointCreated = false;
    }
  } catch (err) {
    if (savepointCreated && rawExecutor) {
      try {
        await rawExecutor.call(prisma, `ROLLBACK TO SAVEPOINT ${SAVEPOINT_NAME}`);
        await rawExecutor.call(prisma, `RELEASE SAVEPOINT ${SAVEPOINT_NAME}`);
      } catch (rbErr) {
        logger.error(
          `Failed to rollback promo savepoint for ${code}: ${rbErr instanceof Error ? rbErr.message : String(rbErr)}`,
        );
      }
    }
    logger.error(
      `Failed to decrement promo usage for ${code}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
