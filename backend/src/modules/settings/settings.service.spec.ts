import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CurrentUserPayload } from '../../types';
import { AuditService } from '../audit/audit.service';
import { CreateBannerDto } from './dto/create-banner.dto';
import { CreatePromoDto } from './dto/create-promo.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';
import { UpdatePromoDto } from './dto/update-promo.dto';
import { SettingsService } from './settings.service';

describe('SettingsService', () => {
  let service: SettingsService;
  let prisma: {
    heroBanner: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    promoCode: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };
  let auditService: { log: jest.Mock };
  let storageService: { deleteBannerImage: jest.Mock };

  const actor: CurrentUserPayload = {
    id: 'owner-1',
    email: 'owner@gmail.com',
    role: 'owner',
  };

  beforeEach(async () => {
    prisma = {
      heroBanner: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      promoCode: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    auditService = { log: jest.fn().mockResolvedValue(undefined) };
    storageService = { deleteBannerImage: jest.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettingsService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
        { provide: StorageService, useValue: storageService },
      ],
    }).compile();

    service = module.get<SettingsService>(SettingsService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('Banners', () => {
    it('returns banners ordered by sort_order', async () => {
      prisma.heroBanner.findMany.mockResolvedValue([{ id: 'b1', title: 'Lebaran' }]);
      const res = await service.getBanners();
      expect(res.success).toBe(true);
      expect(res.data).toHaveLength(1);
    });

    it('creates a banner and logs audit entry', async () => {
      prisma.heroBanner.create.mockResolvedValue({ id: 'b1', title: 'Promo' });

      const res = await service.createBanner(
        {
          title: 'Promo',
          image_url: '/uploads/banners/banner-1.png',
          promo_code: 'lebaran26',
        },
        actor,
      );

      expect(res.success).toBe(true);
      expect(prisma.heroBanner.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          promo_code: 'LEBARAN26',
          cta_text: 'Belanja Sekarang',
        }),
      });
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'create_banner', entityId: 'b1' }),
      );
    });

    it('rejects empty updateBanner payload and missing banner', async () => {
      await expect(service.updateBanner('b1', {}, actor)).rejects.toThrow(BadRequestException);

      prisma.heroBanner.findUnique.mockResolvedValue(null);
      await expect(service.updateBanner('b1', { title: 'New' }, actor)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('updates banner and removes replaced local image', async () => {
      prisma.heroBanner.findUnique.mockResolvedValue({
        id: 'b1',
        image_url: '/uploads/banners/old.png',
      });
      prisma.heroBanner.update.mockResolvedValue({
        id: 'b1',
        image_url: '/uploads/banners/new.png',
      });

      const res = await service.updateBanner(
        'b1',
        { image_url: '/uploads/banners/new.png' },
        actor,
      );

      expect(res.success).toBe(true);
      expect(storageService.deleteBannerImage).toHaveBeenCalledWith('/uploads/banners/old.png');
    });

    it('deletes banner, cleans up image file, and throws NotFoundException if missing', async () => {
      prisma.heroBanner.findUnique.mockResolvedValueOnce(null);
      await expect(service.deleteBanner('missing', actor)).rejects.toThrow(NotFoundException);

      prisma.heroBanner.findUnique.mockResolvedValueOnce({
        id: 'b1',
        image_url: '/uploads/banners/banner-1.png',
      });
      prisma.heroBanner.delete.mockResolvedValue({});

      const res = await service.deleteBanner('b1', actor);
      expect(res.success).toBe(true);
      expect(storageService.deleteBannerImage).toHaveBeenCalledWith('/uploads/banners/banner-1.png');
    });
  });

  describe('Promos', () => {
    const samplePromo = {
      id: 'p1',
      code: 'LEBARAN26',
      discount_type: 'percentage',
      discount_value: 15,
      max_discount: 50000,
      min_order_value: 100000,
      start_date: new Date('2026-01-01T00:00:00Z'),
      end_date: new Date('2027-01-01T00:00:00Z'),
      usage_limit: 100,
      used_count: 2,
      is_active: true,
      created_at: new Date(),
      updated_at: new Date(),
    };

    it('lists serialized promos', async () => {
      prisma.promoCode.findMany.mockResolvedValue([samplePromo]);
      const res = await service.getPromos();
      expect(res.success).toBe(true);
      expect(res.data[0].discount_value).toBe(15);
    });

    it('validates percentage cap, date order, and duplicate code on createPromo', async () => {
      await expect(
        service.createPromo(
          { code: 'BAD', discount_type: 'percentage', discount_value: 150 },
          actor,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createPromo(
          {
            code: 'BADDATE',
            discount_type: 'nominal',
            discount_value: 10000,
            start_date: '2026-05-10T00:00:00Z',
            end_date: '2026-05-01T00:00:00Z',
          },
          actor,
        ),
      ).rejects.toThrow(BadRequestException);

      const p2002 = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '6.19.0',
      });
      prisma.promoCode.create.mockRejectedValueOnce(p2002);
      await expect(
        service.createPromo(
          { code: 'LEBARAN26', discount_type: 'nominal', discount_value: 10000 },
          actor,
        ),
      ).rejects.toThrow(BadRequestException);

      prisma.promoCode.create.mockResolvedValueOnce(samplePromo);
      const created = await service.createPromo(
        { code: 'LEBARAN26', discount_type: 'percentage', discount_value: 15 },
        actor,
      );
      expect(created.success).toBe(true);
    });

    it('updates and deletes promo codes with proper error handling', async () => {
      await expect(service.updatePromo('p1', {}, actor)).rejects.toThrow(BadRequestException);

      prisma.promoCode.findUnique.mockResolvedValue(samplePromo);
      prisma.promoCode.update.mockResolvedValue({ ...samplePromo, discount_type: 'nominal', max_discount: null });

      const updated = await service.updatePromo(
        'p1',
        { discount_type: 'nominal', discount_value: 20000 },
        actor,
      );
      expect(updated.success).toBe(true);
      expect(prisma.promoCode.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ max_discount: null }),
        }),
      );

      prisma.promoCode.delete.mockResolvedValueOnce({});
      const deleted = await service.deletePromo('p1', actor);
      expect(deleted.success).toBe(true);

      const p2025 = new Prisma.PrismaClientKnownRequestError('Record not found', {
        code: 'P2025',
        clientVersion: '6.19.0',
      });
      prisma.promoCode.delete.mockRejectedValueOnce(p2025);
      await expect(service.deletePromo('missing', actor)).rejects.toThrow(NotFoundException);

      prisma.promoCode.findMany.mockRejectedValueOnce(new Error('db fail'));
      await expect(service.getPromos()).rejects.toThrow(InternalServerErrorException);
    });

    it('rejects end_date in the past when start_date is omitted on createPromo', async () => {
      await expect(
        service.createPromo(
          {
            code: 'EXPIREDNOW',
            discount_type: 'nominal',
            discount_value: 10000,
            end_date: '2020-01-01T00:00:00Z',
          },
          actor,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('validates banner and promo DTOs: rejects null on non-nullable fields, backslash link_url, max_discount=0, and numeric overflows', () => {
      const badBannerUpdate = plainToInstance(UpdateBannerDto, {
        title: null,
        image_url: null,
        is_active: null,
        sort_order: null,
        link_url: '/\\evil.com',
      });
      expect(validateSync(badBannerUpdate).map((e) => e.property).sort()).toEqual([
        'image_url',
        'is_active',
        'link_url',
        'sort_order',
        'title',
      ]);

      const badCreateBanner = plainToInstance(CreateBannerDto, {
        title: 'Promo',
        image_url: '/uploads/banners/a.png',
        link_url: '/promo\r\nSet-Cookie: a=1',
        is_active: null,
        sort_order: null,
      });
      expect(validateSync(badCreateBanner).map((e) => e.property).sort()).toEqual([
        'is_active',
        'link_url',
        'sort_order',
      ]);

      const validNullableBanner = plainToInstance(CreateBannerDto, {
        title: 'Promo',
        subtitle: null,
        promo_code: null,
        cta_text: null,
        image_url: '/uploads/banners/a.png',
        link_url: null,
      });
      expect(validateSync(validNullableBanner)).toHaveLength(0);

      const badPromoUpdate = plainToInstance(UpdatePromoDto, {
        code: null,
        discount_type: null,
        discount_value: null,
        is_active: null,
        max_discount: 0,
      });
      expect(validateSync(badPromoUpdate).map((e) => e.property).sort()).toEqual([
        'code',
        'discount_type',
        'discount_value',
        'is_active',
        'max_discount',
      ]);

      const badCreatePromo = plainToInstance(CreatePromoDto, {
        code: 'TEST10',
        discount_type: 'percentage',
        discount_value: 1_000_000_000,
        max_discount: 0,
        min_order_value: 1_000_000_000,
        usage_limit: 2_000_000,
        is_active: null,
      });
      expect(validateSync(badCreatePromo).map((e) => e.property).sort()).toEqual([
        'discount_value',
        'is_active',
        'max_discount',
        'min_order_value',
        'usage_limit',
      ]);
    });
  });
});
