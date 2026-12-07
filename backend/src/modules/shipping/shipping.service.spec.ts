import { BadGatewayException, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { PrismaService } from '../../prisma/prisma.service';
import { RatesDto } from './dto/rates.dto';
import { ShippingService } from './shipping.service';

describe('ShippingService', () => {
  const originalFetch = global.fetch;

  const createService = async (provider: 'mock' | 'biteship') => {
    const prisma = {
      shippingArea: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
      },
    };
    const configService = {
      get: jest.fn((key: string, fallback?: string) => {
        if (key === 'SHIPPING_PROVIDER') return provider;
        if (key === 'BITESHIP_ORIGIN_AREA_ID') return 'ORIGIN_AREA_123';
        return fallback;
      }),
      getOrThrow: jest.fn((key: string) => {
        if (key === 'BITESHIP_API_KEY') return 'biteship-test-key';
        if (key === 'BITESHIP_ORIGIN_AREA_ID') return 'ORIGIN_AREA_123';
        throw new Error(`Missing config: ${key}`);
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ShippingService,
        { provide: ConfigService, useValue: configService },
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    return { service: module.get<ShippingService>(ShippingService), prisma };
  };

  beforeEach(() => {
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.clearAllMocks();
    global.fetch = originalFetch;
  });

  describe('mock mode (default offline)', () => {
    it('calculates deterministic offline rates from Prisma shipping_areas zone', async () => {
      const { service, prisma } = await createService('mock');
      prisma.shippingArea.findUnique.mockResolvedValue({
        id: 'IDNP15IDNC26IDND277',
        zone: 'balikpapan_local',
      });

      const res = await service.getRates('IDNP15IDNC26IDND277', 800, 14, 14, 11);

      expect(global.fetch).not.toHaveBeenCalled();
      expect(res.data.length).toBe(7);
      expect(res.data[0]).toEqual({
        id: 'jne-reg',
        code: 'jne',
        name: 'JNE - REG',
        cost: 9000,
        estimation: '1 - 2 hari',
      });
    });

    it('applies volumetric weight when larger than actual weight and rejects unknown area IDs', async () => {
      const { service, prisma } = await createService('mock');
      prisma.shippingArea.findUnique.mockResolvedValueOnce({
        id: 'IDNP6IDNC152IDND123',
        zone: 'jawa',
      });

      // 30*30*20 / 6000 = 3 kg vs 1 kg actual
      const res = await service.getRates('IDNP6IDNC152IDND123', 1000, 30, 30, 20);
      const jneReg = res.data.find((r) => r.id === 'jne-reg');
      expect(jneReg?.cost).toBe(28000 * 3);

      prisma.shippingArea.findUnique.mockResolvedValueOnce(null);
      await expect(service.getRates('UNKNOWN_AREA', 1000, 30, 30, 20)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects null numeric fields in RatesDto while allowing omitted fields', () => {
      const validMinimal = plainToInstance(RatesDto, { destination: 'AREA_1' });
      expect(validateSync(validMinimal)).toHaveLength(0);

      const nullNumerics = plainToInstance(RatesDto, {
        destination: 'AREA_1',
        weight: null,
        length: null,
        width: null,
        height: null,
        itemValue: null,
      });
      expect(validateSync(nullNumerics).map((e) => e.property).sort()).toEqual([
        'height',
        'itemValue',
        'length',
        'weight',
        'width',
      ]);
    });

    it('searches offline Prisma shipping_areas and caches normalized queries', async () => {
      const { service, prisma } = await createService('mock');
      prisma.shippingArea.findMany.mockResolvedValue([
        {
          id: 'IDNP15IDNC26IDND277',
          label: 'Balikpapan Selatan, Kota Balikpapan, Kalimantan Timur 76114',
        },
      ]);

      expect((await service.searchAreas('ab')).data).toEqual([]);
      expect((await service.searchAreas('a'.repeat(101))).data).toEqual([]);

      const first = await service.searchAreas('  Balikpapan  ');
      const second = await service.searchAreas('balikpapan');

      expect(prisma.shippingArea.findMany).toHaveBeenCalledTimes(1);
      expect(first.data).toHaveLength(1);
      expect(second.data).toEqual(first.data);
    });
  });

  describe('biteship mode (live API adapter)', () => {
    it('maps valid Biteship rates response', async () => {
      const { service } = await createService('biteship');
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          pricing: [
            {
              courier_code: 'jne',
              courier_name: 'JNE',
              courier_service_code: 'reg',
              courier_service_name: 'REG',
              price: 15000,
              shipment_duration_range: '2-3',
              shipment_duration_unit: 'days',
            },
          ],
        }),
      });

      const result = await service.getRates('DEST_456', 1000, 20, 20, 15, 100000);

      expect(result.data).toEqual([
        {
          id: 'jne-reg',
          code: 'jne',
          name: 'JNE - REG',
          cost: 15000,
          estimation: '2-3 days',
        },
      ]);
    });

    it('throws BadGatewayException on Biteship HTTP error or network failure', async () => {
      const { service } = await createService('biteship');
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: jest.fn().mockResolvedValue({ error: 'Upstream fail' }),
      });
      await expect(service.getRates('DEST_456')).rejects.toThrow(BadGatewayException);

      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('ECONNREFUSED'));
      await expect(service.getRates('DEST_456')).rejects.toThrow(BadGatewayException);
    });

    it('maps Biteship areas search and handles upstream errors', async () => {
      const { service } = await createService('biteship');
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({
          areas: [{ id: 'area-1', name: 'Kebayoran Baru, Jakarta Selatan' }],
        }),
      });

      const res = await service.searchAreas('kebayoran');
      expect(res.data).toEqual([
        {
          id: 'area-1',
          name: 'Kebayoran Baru, Jakarta Selatan',
          label: 'Kebayoran Baru, Jakarta Selatan',
        },
      ]);

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: jest.fn().mockResolvedValue({ error: 'Forbidden' }),
      });
      await expect(service.searchAreas('bandung')).rejects.toThrow(BadGatewayException);
    });
  });
});
