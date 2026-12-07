import { BadRequestException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CreateBannerDto } from './dto/create-banner.dto';
import { CreatePromoDto } from './dto/create-promo.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';
import { SettingsService } from './settings.service';

/* ------------------------------------------------------------------ */
/*  Supabase mock helpers                                              */
/* ------------------------------------------------------------------ */
const mockChain = (terminal: Record<string, unknown>) => {
  const chain: Record<string, jest.Mock> = {};
  const wrap = (obj: Record<string, jest.Mock>) => {
    for (const key of ['select', 'insert', 'update', 'delete', 'eq', 'order', 'from']) {
      if (!obj[key]) obj[key] = jest.fn().mockReturnValue(obj);
    }
    return obj;
  };
  chain.single = jest.fn().mockResolvedValue(terminal);
  chain.maybeSingle = jest.fn().mockResolvedValue(terminal);
  wrap(chain);
  chain.order.mockResolvedValue(terminal);
  chain.select.mockReturnValue(chain);
  return chain;
};

const buildSupabase = (chain: Record<string, jest.Mock>) => ({
  adminClient: { from: jest.fn().mockReturnValue(chain) },
});

describe('SettingsService', () => {
  let service: SettingsService;
  let chain: ReturnType<typeof mockChain>;
  let supabase: ReturnType<typeof buildSupabase>;
  let auditLog: jest.Mock;

  const caller = { id: 'owner-1', email: 'owner@test.com', role: 'owner' };

  beforeEach(() => {
    chain = mockChain({ data: null, error: null });
    supabase = buildSupabase(chain);
    auditLog = jest.fn().mockResolvedValue(undefined);
    service = new SettingsService(supabase as any, { log: auditLog } as any);
  });

  /* ======================== BANNERS ======================== */

  describe('getBanners', () => {
    it('returns banners on success', async () => {
      const banners = [{ id: '1', title: 'Banner 1' }];
      chain.order.mockResolvedValueOnce({ data: banners, error: null });

      const result = await service.getBanners();

      expect(result).toEqual({ success: true, data: banners });
      expect(supabase.adminClient.from).toHaveBeenCalledWith('hero_banners');
    });

    it('returns empty array when data is null', async () => {
      chain.order.mockResolvedValueOnce({ data: null, error: null });

      const result = await service.getBanners();

      expect(result).toEqual({ success: true, data: [] });
    });

    it('throws InternalServerErrorException on DB error', async () => {
      chain.order.mockResolvedValueOnce({ data: null, error: { message: 'db down' } });

      await expect(service.getBanners()).rejects.toThrow(InternalServerErrorException);
    });
  });

  describe('createBanner', () => {
    it('creates and returns banner with defaults and normalized promo_code', async () => {
      const created = { id: '1', title: 'New', sort_order: 0, is_active: true, promo_code: 'HEMAT10' };
      chain.single.mockResolvedValueOnce({ data: created, error: null });

      const result = await service.createBanner({ title: 'New', promo_code: ' hemat10 ' } as any, caller);

      expect(chain.insert).toHaveBeenCalledWith([
        expect.objectContaining({ sort_order: 0, is_active: true, promo_code: 'HEMAT10' }),
      ]);
      expect(result).toEqual({ success: true, data: created });
      expect(auditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'create_banner', entity_id: '1' }));
    });

    it('throws InternalServerErrorException on DB error', async () => {
      chain.single.mockResolvedValueOnce({ data: null, error: { message: 'dup' } });

      await expect(service.createBanner({} as any)).rejects.toThrow(InternalServerErrorException);
    });
  });

  describe('updateBanner', () => {
    it('updates and returns banner', async () => {
      const updated = { id: '1', title: 'Updated' };
      chain.maybeSingle.mockResolvedValueOnce({ data: updated, error: null });

      const result = await service.updateBanner('1', { title: 'Updated' } as any, caller);

      expect(result).toEqual({ success: true, data: updated });
      expect(auditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'update_banner', entity_id: '1' }));
    });

    it('throws BadRequestException on empty update payload', async () => {
      await expect(service.updateBanner('1', {} as any, caller)).rejects.toThrow(BadRequestException);
    });

    it('throws NotFoundException when banner does not exist', async () => {
      chain.maybeSingle.mockResolvedValueOnce({ data: null, error: null });

      await expect(service.updateBanner('999', { title: 'X' } as any, caller)).rejects.toThrow(NotFoundException);
      expect(auditLog).not.toHaveBeenCalled();
    });

    it('throws InternalServerErrorException on DB error', async () => {
      chain.maybeSingle.mockResolvedValueOnce({ data: null, error: { message: 'db failure' } });

      await expect(service.updateBanner('999', { title: 'X' } as any)).rejects.toThrow(InternalServerErrorException);
    });
  });

  describe('deleteBanner', () => {
    it('deletes banner successfully and logs audit', async () => {
      chain.select.mockResolvedValueOnce({ data: [{ id: '1' }], error: null });

      const result = await service.deleteBanner('1', caller);

      expect(result).toEqual({ success: true });
      expect(auditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'delete_banner', entity_id: '1' }));
    });

    it('throws NotFoundException when 0 rows deleted and skips audit log', async () => {
      chain.select.mockResolvedValueOnce({ data: [], error: null });

      await expect(service.deleteBanner('missing', caller)).rejects.toThrow(NotFoundException);
      expect(auditLog).not.toHaveBeenCalled();
    });

    it('throws on DB error', async () => {
      chain.select.mockResolvedValueOnce({ data: null, error: { message: 'fk constraint' } });

      await expect(service.deleteBanner('1')).rejects.toThrow(InternalServerErrorException);
    });
  });

  /* ======================== PROMOS ======================== */

  describe('getPromos', () => {
    it('returns promos on success', async () => {
      const promos = [{ id: '1', code: 'SAVE10' }];
      chain.order.mockResolvedValueOnce({ data: promos, error: null });

      const result = await service.getPromos();

      expect(result).toEqual({ success: true, data: promos });
      expect(supabase.adminClient.from).toHaveBeenCalledWith('promo_codes');
    });

    it('throws InternalServerErrorException on DB error', async () => {
      chain.order.mockResolvedValueOnce({ data: null, error: { message: 'timeout' } });

      await expect(service.getPromos()).rejects.toThrow(InternalServerErrorException);
    });
  });

  describe('createPromo', () => {
    it('creates promo successfully, normalizes code, and clears max_discount for nominal promos', async () => {
      const promo = { id: '1', code: 'SAVE10', max_discount: null };
      chain.single.mockResolvedValueOnce({ data: promo, error: null });

      const result = await service.createPromo(
        {
          code: '  save10  ',
          discount_type: 'nominal',
          discount_value: 5000,
          max_discount: 20000,
        } as any,
        caller,
      );

      expect(chain.insert).toHaveBeenCalledWith([
        expect.objectContaining({ code: 'SAVE10', max_discount: null }),
      ]);
      expect(result).toEqual({ success: true, data: promo });
      expect(auditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'create_promo', entity_id: '1' }));
    });

    it('rejects percentage discount > 100 and negative max_discount/min_order_value', async () => {
      await expect(
        service.createPromo({ code: 'PCT', discount_type: 'percentage', discount_value: 150 } as any),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createPromo({ code: 'NEG1', discount_type: 'percentage', discount_value: 10, max_discount: -5 } as any),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createPromo({ code: 'NEG2', discount_type: 'nominal', discount_value: 1000, min_order_value: -1 } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects end_date before or equal to start_date', async () => {
      await expect(
        service.createPromo({
          code: 'DATE1',
          discount_type: 'nominal',
          discount_value: 1000,
          start_date: '2026-12-01T00:00:00Z',
          end_date: '2026-01-01T00:00:00Z',
        } as any),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createPromo({
          code: 'DATE2',
          discount_type: 'nominal',
          discount_value: 1000,
          start_date: '2026-12-01T00:00:00Z',
          end_date: '2026-12-01T00:00:00Z',
        } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException on duplicate promo code (PG 23505)', async () => {
      chain.single.mockResolvedValueOnce({ data: null, error: { code: '23505', message: 'duplicate key' } });

      await expect(
        service.createPromo({ code: 'DUP', discount_type: 'nominal', discount_value: 1000 } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws InternalServerErrorException on generic DB error', async () => {
      chain.single.mockResolvedValueOnce({ data: null, error: { message: 'db down' } });

      await expect(
        service.createPromo({ code: 'ERR', discount_type: 'nominal', discount_value: 1000 } as any),
      ).rejects.toThrow(InternalServerErrorException);
    });
  });

  describe('updatePromo', () => {
    it('updates promo successfully', async () => {
      const existing = { discount_type: 'nominal', discount_value: 5000, start_date: null, end_date: null };
      const updated = { id: '1', code: 'SAVE20' };
      chain.maybeSingle.mockResolvedValueOnce({ data: existing, error: null });
      chain.maybeSingle.mockResolvedValueOnce({ data: updated, error: null });

      const result = await service.updatePromo('1', { discount_value: 2000 } as any, caller);

      expect(result).toEqual({ success: true, data: updated });
      expect(auditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'update_promo', entity_id: '1' }));
    });

    it('rejects percentage discount > 100 on update', async () => {
      const existing = { discount_type: 'percentage', discount_value: 10, start_date: null, end_date: null };
      chain.maybeSingle.mockResolvedValueOnce({ data: existing, error: null });

      await expect(
        service.updatePromo('1', { discount_type: 'percentage', discount_value: 200 } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects end_date before or equal to start_date on update', async () => {
      const existing = { discount_type: 'nominal', discount_value: 5000, start_date: '2026-12-01T00:00:00Z', end_date: null };
      chain.maybeSingle.mockResolvedValueOnce({ data: existing, error: null });

      await expect(
        service.updatePromo('1', { end_date: '2026-01-01T00:00:00Z' } as any),
      ).rejects.toThrow(BadRequestException);

      chain.maybeSingle.mockResolvedValueOnce({ data: existing, error: null });
      await expect(
        service.updatePromo('1', { end_date: '2026-12-01T00:00:00Z' } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects updating ONLY start_date past existing end_date', async () => {
      const existing = {
        discount_type: 'nominal',
        discount_value: 5000,
        start_date: '2026-01-01T00:00:00Z',
        end_date: '2026-06-01T00:00:00Z',
      };
      chain.maybeSingle.mockResolvedValueOnce({ data: existing, error: null });

      await expect(
        service.updatePromo('1', { start_date: '2026-12-01T00:00:00Z' } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws NotFoundException when promo not found', async () => {
      chain.maybeSingle.mockResolvedValueOnce({ data: null, error: null });

      await expect(
        service.updatePromo('nonexistent', { discount_value: 1000 } as any),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws BadRequestException on duplicate promo code (PG 23505) on update', async () => {
      const existing = { discount_type: 'nominal', discount_value: 5000, start_date: null, end_date: null };
      chain.maybeSingle.mockResolvedValueOnce({ data: existing, error: null });
      chain.maybeSingle.mockResolvedValueOnce({ data: null, error: { code: '23505', message: 'dup' } });

      await expect(service.updatePromo('1', { code: 'EXISTING' } as any)).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException on empty update payload', async () => {
      await expect(service.updatePromo('1', {} as any)).rejects.toThrow(BadRequestException);
    });

    it('normalizes code and clears max_discount when switching promo to nominal', async () => {
      const existing = { discount_type: 'percentage', discount_value: 15, start_date: null, end_date: null };
      const updated = { id: '1', code: 'FLAT5K', discount_type: 'nominal', max_discount: null };
      chain.maybeSingle.mockResolvedValueOnce({ data: existing, error: null });
      chain.maybeSingle.mockResolvedValueOnce({ data: updated, error: null });

      const result = await service.updatePromo(
        '1',
        { code: ' flat5k ', discount_type: 'nominal', discount_value: 5000 } as any,
        caller,
      );

      expect(chain.update).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'FLAT5K', discount_type: 'nominal', max_discount: null }),
      );
      expect(result).toEqual({ success: true, data: updated });
    });

    it('throws InternalServerErrorException on DB update error', async () => {
      const existing = { discount_type: 'nominal', discount_value: 5000, start_date: null, end_date: null };
      chain.maybeSingle.mockResolvedValueOnce({ data: existing, error: null });
      chain.maybeSingle.mockResolvedValueOnce({ data: null, error: { message: 'db error' } });

      await expect(service.updatePromo('999', { discount_value: 2000 } as any)).rejects.toThrow(InternalServerErrorException);
    });
  });

  describe('deletePromo', () => {
    it('deletes promo successfully and logs audit', async () => {
      chain.select.mockResolvedValueOnce({ data: [{ id: '1' }], error: null });

      const result = await service.deletePromo('1', caller);

      expect(result).toEqual({ success: true });
      expect(auditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'delete_promo', entity_id: '1' }));
    });

    it('throws NotFoundException when 0 rows deleted and skips audit log', async () => {
      chain.select.mockResolvedValueOnce({ data: [], error: null });

      await expect(service.deletePromo('missing', caller)).rejects.toThrow(NotFoundException);
      expect(auditLog).not.toHaveBeenCalled();
    });

    it('throws on DB error', async () => {
      chain.select.mockResolvedValueOnce({ data: null, error: { message: 'constraint' } });

      await expect(service.deletePromo('1')).rejects.toThrow(InternalServerErrorException);
    });
  });

  /* ======================== DTO VALIDATION ======================== */

  describe('Settings DTO validation', () => {
    it('CreateBannerDto rejects empty title, javascript: URLs, and negative/float sort_order', async () => {
      const dto = plainToInstance(CreateBannerDto, {
        title: '   ',
        image_url: 'javascript:alert(1)',
        link_url: '//evil.com',
        sort_order: -1.5,
      });
      const errors = await validate(dto);
      expect(errors.map((e) => e.property)).toEqual(
        expect.arrayContaining(['title', 'image_url', 'link_url', 'sort_order']),
      );
    });

    it('UpdateBannerDto accepts relative path link_url and https image_url', async () => {
      const dto = plainToInstance(UpdateBannerDto, {
        image_url: 'https://cdn.example.com/banner.webp',
        link_url: '/product/nastar',
        sort_order: 0,
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('CreatePromoDto transforms lowercase/padded code to uppercase and rejects non-integer usage_limit', async () => {
      const validDto = plainToInstance(CreatePromoDto, {
        code: '  hemat_10  ',
        discount_type: 'nominal',
        discount_value: 10000,
        usage_limit: 5,
      });
      expect(validDto.code).toBe('HEMAT_10');
      expect(await validate(validDto)).toHaveLength(0);

      const invalidDto = plainToInstance(CreatePromoDto, {
        code: 'HEMAT10',
        discount_type: 'nominal',
        discount_value: 10000,
        usage_limit: 2.5,
      });
      const errors = await validate(invalidDto);
      expect(errors.map((e) => e.property)).toContain('usage_limit');
    });
  });
});
