import { BadRequestException, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';

import { SupabaseService } from '../../config/supabase.config';

const ALLOWED_ENTITY_TYPES = new Set(['order', 'product', 'admin', 'promo', 'banner']);
const MAX_DETAILS_JSON_BYTES = 8192;

export interface AuditLogEntry {
  user_id: string;
  user_email: string;
  user_role: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  details?: Record<string, unknown>;
}

function sanitizeDetails(details?: Record<string, unknown>): Record<string, unknown> {
  if (!details || typeof details !== 'object') return {};
  try {
    const serialized = JSON.stringify(details);
    if (serialized.length <= MAX_DETAILS_JSON_BYTES) {
      return JSON.parse(serialized) as Record<string, unknown>;
    }
    return {
      _truncated: true,
      preview: serialized.slice(0, 1024),
    };
  } catch {
    return { _unserializable: true };
  }
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly supabaseService: SupabaseService) {}

  /** Fire-and-forget audit log - never throws, never blocks the caller */
  async log(entry: AuditLogEntry): Promise<void> {
    try {
      const safeDetails = sanitizeDetails(entry.details);
      const { error } = await this.supabaseService.adminClient
        .from('audit_logs')
        .insert({
          user_id: entry.user_id,
          user_email: entry.user_email,
          user_role: entry.user_role,
          action: entry.action,
          entity_type: entry.entity_type,
          entity_id: entry.entity_id || null,
          details: safeDetails,
        });

      if (error) {
        this.logger.error(`Failed to write audit log: ${error.message}`);
      }
    } catch (err) {
      this.logger.error('Audit log write failed', err instanceof Error ? err.message : err);
    }
  }

  async getLogs(options: {
    page?: number;
    limit?: number;
    entity_type?: string;
  }) {
    const page = Math.max(1, Math.floor(Number(options.page) || 1));
    const limit = Math.min(100, Math.max(1, Math.floor(Number(options.limit) || 50)));
    const offset = (page - 1) * limit;

    const normalizedEntityType = options.entity_type?.trim().toLowerCase();
    if (normalizedEntityType && !ALLOWED_ENTITY_TYPES.has(normalizedEntityType)) {
      throw new BadRequestException(
        `Tipe entitas audit tidak valid. Pilihan: ${Array.from(ALLOWED_ENTITY_TYPES).join(', ')}`,
      );
    }

    let query = this.supabaseService.adminClient
      .from('audit_logs')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (normalizedEntityType) {
      query = query.eq('entity_type', normalizedEntityType);
    }

    const { data, error, count } = await query;
    if (error) {
      this.logger.error(`Failed to fetch audit logs: ${error.message}`);
      throw new InternalServerErrorException('Gagal memuat log audit');
    }

    return {
      data: data || [],
      total: count || 0,
      page,
      limit,
      totalPages: Math.ceil((count || 0) / limit),
    };
  }
}
