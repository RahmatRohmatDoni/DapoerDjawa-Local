import { BadRequestException, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';

import { SupabaseService } from '../../config/supabase.config';
import { CurrentUserPayload } from '../../types';
import { AuditService } from '../audit/audit.service';
import { CreateBannerDto } from './dto/create-banner.dto';
import { CreatePromoDto } from './dto/create-promo.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';
import { UpdatePromoDto } from './dto/update-promo.dto';

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);

  constructor(
    private supabaseService: SupabaseService,
    private auditService: AuditService,
  ) {}

  async getBanners() {
    const { data, error } = await this.supabaseService.adminClient
      .from('hero_banners')
      .select('id, title, subtitle, image_url, link_url, promo_code, cta_text, is_active, sort_order')
      .order('sort_order', { ascending: true });
    if (error) {
      this.logger.error('Failed to fetch banners:', error.message);
      throw new InternalServerErrorException('Gagal memuat banner');
    }
    return { success: true, data: data ?? [] };
  }

  async createBanner(dto: CreateBannerDto, caller?: CurrentUserPayload) {
    const payload = {
      ...dto,
      sort_order: dto.sort_order ?? 0,
      is_active: dto.is_active ?? true,
      ...(dto.promo_code !== undefined
        ? { promo_code: dto.promo_code.trim().toUpperCase() || null }
        : {}),
    };
    const { data, error } = await this.supabaseService.adminClient
      .from('hero_banners')
      .insert([payload])
      .select()
      .single();
    if (error) {
      this.logger.error('Failed to create banner:', error.message);
      throw new InternalServerErrorException('Gagal membuat banner');
    }
    if (caller) {
      await this.auditService.log({
        user_id: caller.id, user_email: caller.email, user_role: caller.role,
        action: 'create_banner', entity_type: 'banner', entity_id: data.id,
        details: { title: dto.title },
      });
    }
    return { success: true, data };
  }

  async updateBanner(id: string, dto: UpdateBannerDto, caller?: CurrentUserPayload) {
    const payload: Record<string, unknown> = { ...dto };
    if (dto.promo_code !== undefined) {
      payload.promo_code = dto.promo_code.trim().toUpperCase() || null;
    }
    if (Object.keys(payload).length === 0) {
      throw new BadRequestException('Tidak ada data banner yang diperbarui');
    }
    const { data, error } = await this.supabaseService.adminClient
      .from('hero_banners')
      .update(payload)
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) {
      this.logger.error('Failed to update banner:', error.message);
      throw new InternalServerErrorException('Gagal memperbarui banner');
    }
    if (!data) {
      throw new NotFoundException('Banner tidak ditemukan');
    }
    if (caller) {
      await this.auditService.log({
        user_id: caller.id, user_email: caller.email, user_role: caller.role,
        action: 'update_banner', entity_type: 'banner', entity_id: id,
        details: { title: data.title ?? dto.title },
      });
    }
    return { success: true, data };
  }

  async deleteBanner(id: string, caller?: CurrentUserPayload) {
    const { data, error } = await this.supabaseService.adminClient
      .from('hero_banners')
      .delete()
      .eq('id', id)
      .select('id');
    if (error) {
      this.logger.error('Failed to delete banner:', error.message);
      throw new InternalServerErrorException('Gagal menghapus banner');
    }
    if (!data?.length) {
      throw new NotFoundException('Banner tidak ditemukan');
    }
    if (caller) {
      await this.auditService.log({
        user_id: caller.id, user_email: caller.email, user_role: caller.role,
        action: 'delete_banner', entity_type: 'banner', entity_id: id,
      });
    }
    return { success: true };
  }

  async getPromos() {
    const { data, error } = await this.supabaseService.adminClient
      .from('promo_codes')
      .select('id, code, discount_type, discount_value, max_discount, min_order_value, usage_limit, used_count, is_active, start_date, end_date, created_at')
      .order('created_at', { ascending: false });
    if (error) {
      this.logger.error('Failed to fetch promos:', error.message);
      throw new InternalServerErrorException('Gagal memuat promo');
    }
    return { success: true, data: data ?? [] };
  }

  async createPromo(dto: CreatePromoDto, caller?: CurrentUserPayload) {
    const normalizedCode = (dto.code || '').trim().toUpperCase();
    if (!normalizedCode) {
      throw new BadRequestException('Kode promo wajib diisi');
    }
    if (dto.discount_type === 'percentage' && dto.discount_value > 100) {
      throw new BadRequestException('Diskon persentase tidak boleh lebih dari 100%');
    }
    if (dto.max_discount !== undefined && dto.max_discount !== null && dto.max_discount < 0) {
      throw new BadRequestException('Maksimal diskon tidak boleh negatif');
    }
    if (dto.min_order_value !== undefined && dto.min_order_value !== null && dto.min_order_value < 0) {
      throw new BadRequestException('Minimal belanja tidak boleh negatif');
    }
    if (dto.start_date && dto.end_date && new Date(dto.end_date) <= new Date(dto.start_date)) {
      throw new BadRequestException('Tanggal selesai harus lebih besar dari tanggal mulai');
    }

    const payload = {
      ...dto,
      code: normalizedCode,
      max_discount: dto.discount_type === 'nominal' ? null : (dto.max_discount ?? null),
    };

    const { data, error } = await this.supabaseService.adminClient
      .from('promo_codes')
      .insert([payload])
      .select()
      .single();
    if (error) {
      if (error.code === '23505') {
        throw new BadRequestException('Kode promo sudah digunakan');
      }
      this.logger.error('Failed to create promo:', error.message);
      throw new InternalServerErrorException('Gagal membuat promo');
    }
    if (caller) {
      await this.auditService.log({
        user_id: caller.id, user_email: caller.email, user_role: caller.role,
        action: 'create_promo', entity_type: 'promo', entity_id: data.id,
        details: { code: normalizedCode },
      });
    }
    return { success: true, data };
  }

  async updatePromo(id: string, dto: UpdatePromoDto, caller?: CurrentUserPayload) {
    const supabase = this.supabaseService.adminClient;

    const updatePayload: Record<string, unknown> = { ...dto };
    if (dto.code !== undefined) {
      const normalizedCode = dto.code.trim().toUpperCase();
      if (!normalizedCode) {
        throw new BadRequestException('Kode promo tidak boleh kosong');
      }
      updatePayload.code = normalizedCode;
    }
    if (Object.keys(updatePayload).length === 0) {
      throw new BadRequestException('Tidak ada data promo yang diperbarui');
    }
    if (dto.max_discount !== undefined && dto.max_discount !== null && dto.max_discount < 0) {
      throw new BadRequestException('Maksimal diskon tidak boleh negatif');
    }
    if (dto.min_order_value !== undefined && dto.min_order_value !== null && dto.min_order_value < 0) {
      throw new BadRequestException('Minimal belanja tidak boleh negatif');
    }

    // Fetch existing promo to validate partial updates correctly
    const { data: existing, error: fetchErr } = await supabase
      .from('promo_codes')
      .select('discount_type, discount_value, start_date, end_date')
      .eq('id', id)
      .maybeSingle();
    if (fetchErr) {
      this.logger.error('Failed to fetch promo:', fetchErr.message);
      throw new InternalServerErrorException('Gagal memuat promo');
    }
    if (!existing) throw new NotFoundException('Promo tidak ditemukan');

    const effectiveType = dto.discount_type ?? existing.discount_type;
    const effectiveValue = dto.discount_value ?? existing.discount_value;
    if (effectiveType === 'percentage' && effectiveValue > 100) {
      throw new BadRequestException('Diskon persentase tidak boleh lebih dari 100%');
    }
    if (effectiveType === 'nominal') {
      updatePayload.max_discount = null;
    }

    const effectiveStart = dto.start_date !== undefined ? dto.start_date : existing.start_date;
    const effectiveEnd = dto.end_date !== undefined ? dto.end_date : existing.end_date;
    if (effectiveStart && effectiveEnd && new Date(effectiveEnd) <= new Date(effectiveStart)) {
      throw new BadRequestException('Tanggal selesai harus lebih besar dari tanggal mulai');
    }

    const { data, error } = await supabase
      .from('promo_codes')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) {
      if (error.code === '23505') {
        throw new BadRequestException('Kode promo sudah digunakan');
      }
      this.logger.error('Failed to update promo:', error.message);
      throw new InternalServerErrorException('Gagal memperbarui promo');
    }
    if (!data) {
      throw new NotFoundException('Promo tidak ditemukan');
    }
    if (caller) {
      await this.auditService.log({
        user_id: caller.id, user_email: caller.email, user_role: caller.role,
        action: 'update_promo', entity_type: 'promo', entity_id: id,
        details: { code: data.code },
      });
    }
    return { success: true, data };
  }

  async deletePromo(id: string, caller?: CurrentUserPayload) {
    const { data, error } = await this.supabaseService.adminClient
      .from('promo_codes')
      .delete()
      .eq('id', id)
      .select('id');
    if (error) {
      this.logger.error('Failed to delete promo:', error.message);
      throw new InternalServerErrorException('Gagal menghapus promo');
    }
    if (!data?.length) {
      throw new NotFoundException('Promo tidak ditemukan');
    }
    if (caller) {
      await this.auditService.log({
        user_id: caller.id, user_email: caller.email, user_role: caller.role,
        action: 'delete_promo', entity_type: 'promo', entity_id: id,
      });
    }
    return { success: true };
  }
}
