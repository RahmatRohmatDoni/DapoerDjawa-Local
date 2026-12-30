import { BadRequestException, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuditLogInput {
  userId: string;
  userEmail: string;
  userRole: string;
  action: string;
  entityType: 'order' | 'product' | 'admin' | 'promo' | 'banner';
  entityId?: string;
  details?: Record<string, unknown>;
}

const VALID_ENTITY_TYPES = new Set(['order', 'product', 'admin', 'promo', 'banner']);
const MAX_DETAILS_SIZE = 8192;

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  private sanitizeDetails(details?: Record<string, unknown>): Prisma.InputJsonValue {
    if (!details || typeof details !== 'object') return {};
    try {
      const json = JSON.stringify(details);
      if (json.length <= MAX_DETAILS_SIZE) {
        return JSON.parse(json) as Prisma.InputJsonValue;
      }
      return { _truncated: true, preview: json.slice(0, 500) };
    } catch {
      return { _unserializable: true };
    }
  }

  async log(input: AuditLogInput): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          user_id: input.userId,
          user_email: input.userEmail,
          user_role: input.userRole,
          action: input.action,
          entity_type: input.entityType,
          entity_id: input.entityId ?? null,
          details: this.sanitizeDetails(input.details),
        },
      });
    } catch (err) {
      this.logger.error('Unexpected error writing audit log', err);
    }
  }

  async getLogs(params: { page?: number; limit?: number; entity_type?: string; entityType?: string }) {
    const rawPage = Number(params.page);
    const rawLimit = Number(params.limit);
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
    const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(Math.floor(rawLimit), 100) : 50;
    const skip = (page - 1) * limit;

    const rawEntity = params.entity_type ?? params.entityType;
    const entityFilter = typeof rawEntity === 'string' ? rawEntity.trim().toLowerCase() : '';
    if (entityFilter && !VALID_ENTITY_TYPES.has(entityFilter)) {
      throw new BadRequestException('entity_type tidak dikenal');
    }
    const where = entityFilter ? { entity_type: entityFilter } : undefined;

    try {
      const [data, total] = await this.prisma.$transaction([
        this.prisma.auditLog.findMany({
          where,
          orderBy: { created_at: 'desc' },
          skip,
          take: limit,
        }),
        this.prisma.auditLog.count({ where }),
      ]);

      return {
        data,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      };
    } catch (err) {
      this.logger.error('Failed to fetch audit logs:', err);
      throw new InternalServerErrorException('Gagal memuat log audit');
    }
  }
}
