import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../common/storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { CurrentUserPayload } from '../../types';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';
import { CreatePromoDto } from './dto/create-promo.dto';
import { UpdatePromoDto } from './dto/update-promo.dto';

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storageService: StorageService,
  ) {}

  private serializePromo(p: {
    id: string;
    code: string;
    discount_type: string;
    discount_value: unknown;
    max_discount: unknown;
    min_order_value: unknown;
    start_date: Date | null;
    end_date: Date | null;
    usage_limit: number | null;
    used_count: number;
    is_active: boolean;
    created_at: Date;
    updated_at: Date;
  }) {
    return {
      ...p,
      discount_value: Number(p.discount_value),
      max_discount: p.max_discount != null ? Number(p.max_discount) : null,
      min_order_value: p.min_order_value != null ? Number(p.min_order_value) : 0,
    };
  }

  // ==================== HERO BANNERS ====================

  async getBanners() {
    try {
      const data = await this.prisma.heroBanner.findMany({
        orderBy: [{ sort_order: 'asc' }, { created_at: 'asc' }],
      });
      return { success: true, data };
    } catch (err) {
      this.logger.error('Failed to fetch banners:', err);
      throw new InternalServerErrorException('Gagal memuat daftar banner');
    }
  }

  async createBanner(dto: CreateBannerDto, actor: CurrentUserPayload) {
    try {
      const data = await this.prisma.heroBanner.create({
        data: {
          title: dto.title,
          subtitle: dto.subtitle?.trim() || null,
          promo_code: dto.promo_code?.trim().toUpperCase() || null,
          cta_text: dto.cta_text?.trim() || 'Belanja Sekarang',
          image_url: dto.image_url,
          link_url: dto.link_url?.trim() || null,
          is_active: dto.is_active ?? true,
          sort_order: dto.sort_order ?? 0,
        },
      });

      await this.auditService.log({
        userId: actor.id,
        userEmail: actor.email,
        userRole: actor.role,
        action: 'create_banner',
        entityType: 'banner',
        entityId: data.id,
        details: { title: dto.title, promo_code: dto.promo_code || null },
      });

      return { success: true, data };
    } catch (err) {
      this.logger.error('Failed to create banner:', err);
      throw new InternalServerErrorException('Gagal membuat banner');
    }
  }

  async updateBanner(id: string, dto: UpdateBannerDto, actor: CurrentUserPayload) {
    const updateData: Prisma.HeroBannerUpdateInput = {};
    if (dto.title !== undefined && dto.title !== null) updateData.title = dto.title;
    if (dto.subtitle !== undefined) updateData.subtitle = dto.subtitle?.trim() || null;
    if (dto.promo_code !== undefined) updateData.promo_code = dto.promo_code?.trim().toUpperCase() || null;
    if (dto.cta_text !== undefined) updateData.cta_text = dto.cta_text?.trim() || null;
    if (dto.image_url !== undefined && dto.image_url !== null) updateData.image_url = dto.image_url;
    if (dto.link_url !== undefined) updateData.link_url = dto.link_url?.trim() || null;
    if (dto.is_active !== undefined && dto.is_active !== null) updateData.is_active = dto.is_active;
    if (dto.sort_order !== undefined && dto.sort_order !== null) updateData.sort_order = dto.sort_order;

    if (Object.keys(updateData).length === 0) {
      throw new BadRequestException('Tidak ada field yang diperbarui');
    }

    const existing = await this.prisma.heroBanner.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Banner tidak ditemukan');
    }

    try {
      const data = await this.prisma.heroBanner.update({
        where: { id },
        data: updateData,
      });

      if (dto.image_url && existing.image_url !== dto.image_url) {
        await this.storageService.deleteBannerImage(existing.image_url);
      }

      await this.auditService.log({
        userId: actor.id,
        userEmail: actor.email,
        userRole: actor.role,
        action: 'update_banner',
        entityType: 'banner',
        entityId: id,
        details: { ...updateData },
      });

      return { success: true, data };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new NotFoundException('Banner tidak ditemukan');
      }
      this.logger.error('Failed to update banner:', err);
      throw new InternalServerErrorException('Gagal memperbarui banner');
    }
  }

  async deleteBanner(id: string, actor: CurrentUserPayload) {
    const existing = await this.prisma.heroBanner.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Banner tidak ditemukan');
    }

    try {
      await this.prisma.heroBanner.delete({ where: { id } });
      await this.storageService.deleteBannerImage(existing.image_url);

      await this.auditService.log({
        userId: actor.id,
        userEmail: actor.email,
        userRole: actor.role,
        action: 'delete_banner',
        entityType: 'banner',
        entityId: id,
      });

      return { success: true, message: 'Banner berhasil dihapus' };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new NotFoundException('Banner tidak ditemukan');
      }
      this.logger.error('Failed to delete banner:', err);
      throw new InternalServerErrorException('Gagal menghapus banner');
    }
  }

  // ==================== PROMO CODES ====================

  async getPromos() {
    try {
      const rows = await this.prisma.promoCode.findMany({
        orderBy: { created_at: 'desc' },
      });
      return { success: true, data: rows.map((p) => this.serializePromo(p)) };
    } catch (err) {
      this.logger.error('Failed to fetch promos:', err);
      throw new InternalServerErrorException('Gagal memuat daftar kode promo');
    }
  }

  async createPromo(dto: CreatePromoDto, actor: CurrentUserPayload) {
    if (dto.discount_type === 'percentage' && dto.discount_value > 100) {
      throw new BadRequestException('Diskon persentase tidak boleh lebih dari 100%');
    }

    const effectiveStart = dto.start_date ? new Date(dto.start_date) : new Date();
    const effectiveEnd = dto.end_date ? new Date(dto.end_date) : null;
    if (effectiveEnd && effectiveEnd <= effectiveStart) {
      throw new BadRequestException('Tanggal berakhir promo harus setelah tanggal mulai');
    }

    try {
      const created = await this.prisma.promoCode.create({
        data: {
          code: dto.code,
          discount_type: dto.discount_type,
          discount_value: dto.discount_value,
          max_discount: dto.discount_type === 'percentage' ? (dto.max_discount ?? null) : null,
          min_order_value: dto.min_order_value ?? 0,
          usage_limit: dto.usage_limit ?? null,
          is_active: dto.is_active ?? true,
          start_date: effectiveStart,
          end_date: effectiveEnd,
        },
      });

      await this.auditService.log({
        userId: actor.id,
        userEmail: actor.email,
        userRole: actor.role,
        action: 'create_promo',
        entityType: 'promo',
        entityId: created.id,
        details: { code: dto.code, discount_type: dto.discount_type, discount_value: dto.discount_value },
      });

      return { success: true, data: this.serializePromo(created) };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new BadRequestException('Kode promo sudah digunakan');
      }
      this.logger.error('Failed to create promo:', err);
      throw new InternalServerErrorException('Gagal membuat kode promo');
    }
  }

  async updatePromo(id: string, dto: UpdatePromoDto, actor: CurrentUserPayload) {
    const hasFields = Object.values(dto).some((v) => v !== undefined);
    if (!hasFields) {
      throw new BadRequestException('Tidak ada field yang diperbarui');
    }

    const existing = await this.prisma.promoCode.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Kode promo tidak ditemukan');
    }

    const effectiveType = dto.discount_type ?? existing.discount_type;
    const effectiveValue = dto.discount_value ?? Number(existing.discount_value);
    if (effectiveType === 'percentage' && effectiveValue > 100) {
      throw new BadRequestException('Diskon persentase tidak boleh lebih dari 100%');
    }

    const effectiveStart = dto.start_date !== undefined ? dto.start_date : existing.start_date?.toISOString() ?? null;
    const effectiveEnd = dto.end_date !== undefined ? dto.end_date : existing.end_date?.toISOString() ?? null;
    if (effectiveStart && effectiveEnd && new Date(effectiveEnd) <= new Date(effectiveStart)) {
      throw new BadRequestException('Tanggal berakhir promo harus setelah tanggal mulai');
    }

    const updateData: Prisma.PromoCodeUpdateInput = {};
    if (dto.code !== undefined && dto.code !== null) updateData.code = dto.code;
    if (dto.discount_type !== undefined && dto.discount_type !== null) updateData.discount_type = dto.discount_type;
    if (dto.discount_value !== undefined && dto.discount_value !== null) updateData.discount_value = dto.discount_value;
    if (effectiveType === 'nominal') {
      updateData.max_discount = null;
    } else if (dto.max_discount !== undefined) {
      updateData.max_discount = dto.max_discount;
    }
    if (dto.min_order_value !== undefined) updateData.min_order_value = dto.min_order_value;
    if (dto.usage_limit !== undefined) updateData.usage_limit = dto.usage_limit;
    if (dto.is_active !== undefined && dto.is_active !== null) updateData.is_active = dto.is_active;
    if (dto.start_date !== undefined) updateData.start_date = dto.start_date ? new Date(dto.start_date) : null;
    if (dto.end_date !== undefined) updateData.end_date = dto.end_date ? new Date(dto.end_date) : null;

    try {
      const updated = await this.prisma.promoCode.update({
        where: { id },
        data: updateData,
      });

      await this.auditService.log({
        userId: actor.id,
        userEmail: actor.email,
        userRole: actor.role,
        action: 'update_promo',
        entityType: 'promo',
        entityId: id,
        details: { ...dto },
      });

      return { success: true, data: this.serializePromo(updated) };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === 'P2002') throw new BadRequestException('Kode promo sudah digunakan');
        if (err.code === 'P2025') throw new NotFoundException('Kode promo tidak ditemukan');
      }
      this.logger.error('Failed to update promo:', err);
      throw new InternalServerErrorException('Gagal memperbarui kode promo');
    }
  }

  async deletePromo(id: string, actor: CurrentUserPayload) {
    try {
      await this.prisma.promoCode.delete({ where: { id } });

      await this.auditService.log({
        userId: actor.id,
        userEmail: actor.email,
        userRole: actor.role,
        action: 'delete_promo',
        entityType: 'promo',
        entityId: id,
      });

      return { success: true, message: 'Kode promo berhasil dihapus' };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new NotFoundException('Kode promo tidak ditemukan');
      }
      this.logger.error('Failed to delete promo:', err);
      throw new InternalServerErrorException('Gagal menghapus kode promo');
    }
  }
}
