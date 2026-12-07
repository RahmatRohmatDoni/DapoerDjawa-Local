import { BadGatewayException, BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { MemoryCache } from '../../common/utils/cache.util';
import { ShippingRate } from '../../types';

const ZONE_BASE_RATE: Record<string, { reg: number; express: number; regDays: string; expDays: string }> = {
  balikpapan_local: { reg: 9000, express: 16000, regDays: '1 - 2 hari', expDays: '1 hari' },
  kalimantan: { reg: 18000, express: 30000, regDays: '2 - 3 hari', expDays: '1 - 2 hari' },
  jawa: { reg: 28000, express: 46000, regDays: '3 - 4 hari', expDays: '1 - 2 hari' },
  bali_nusa: { reg: 32000, express: 52000, regDays: '3 - 5 hari', expDays: '2 - 3 hari' },
  sulawesi: { reg: 26000, express: 42000, regDays: '2 - 4 hari', expDays: '1 - 2 hari' },
  sumatera: { reg: 34000, express: 56000, regDays: '4 - 6 hari', expDays: '2 - 3 hari' },
  maluku_papua: { reg: 48000, express: 76000, regDays: '5 - 7 hari', expDays: '3 - 4 hari' },
};

function roundToThousand(val: number): number {
  return Math.max(1000, Math.round(val / 1000) * 1000);
}

@Injectable()
export class ShippingService {
  private readonly logger = new Logger(ShippingService.name);
  private readonly areaCache = new MemoryCache();

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  private isMockMode(): boolean {
    const provider = (this.configService.get<string>('SHIPPING_PROVIDER', 'mock') || 'mock')
      .trim()
      .toLowerCase();
    return provider !== 'biteship';
  }

  async getRates(
    destination: string,
    weight = 1000,
    length = 10,
    width = 10,
    height = 10,
    itemValue = 50000,
  ): Promise<{ data: ShippingRate[]; error?: string }> {
    if (this.isMockMode()) {
      return this.getMockRates(destination, weight, length, width, height);
    }

    const apiKey = this.configService.getOrThrow<string>('BITESHIP_API_KEY');
    const originAreaId = this.configService.getOrThrow<string>('BITESHIP_ORIGIN_AREA_ID');

    const payload = {
      origin_area_id: originAreaId,
      destination_area_id: destination,
      couriers: 'jne,jnt,sicepat,anteraja,ninja',
      items: [
        {
          name: 'Paket Kue Kering DapoerDjawa',
          value: Math.max(0, Math.round(itemValue)),
          length: Math.max(1, Math.ceil(length)),
          width: Math.max(1, Math.ceil(width)),
          height: Math.max(1, Math.ceil(height)),
          weight: Math.max(1, Math.ceil(weight)),
          quantity: 1,
        },
      ],
    };

    try {
      const response = await fetch('https://api.biteship.com/v1/rates/couriers', {
        method: 'POST',
        headers: {
          Authorization: apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      });

      const result = (await response.json()) as {
        success?: boolean;
        pricing?: Array<{
          courier_code: string;
          courier_name: string;
          courier_service_code: string;
          courier_service_name: string;
          price: number;
          shipment_duration_range?: string;
          shipment_duration_unit?: string;
        }>;
        error?: string;
      };

      if (!response.ok || !result.pricing) {
        this.logger.error('Biteship rates error:', result.error || response.statusText);
        throw new BadGatewayException(result.error || 'Gagal mengambil tarif pengiriman dari Biteship');
      }

      const data: ShippingRate[] = result.pricing.map((p) => ({
        id: `${p.courier_code}-${p.courier_service_code}`,
        code: p.courier_code,
        name: `${p.courier_name} - ${p.courier_service_name}`,
        cost: Math.round(Number(p.price) || 0),
        estimation:
          p.shipment_duration_range && p.shipment_duration_unit
            ? `${p.shipment_duration_range} ${p.shipment_duration_unit}`
            : '2 - 4 hari',
      }));

      return { data };
    } catch (err) {
      if (err instanceof BadGatewayException) throw err;
      this.logger.error('Biteship getRates exception:', err);
      throw new BadGatewayException('Layanan ongkos kirim sedang tidak tersedia');
    }
  }

  private async getMockRates(
    destination: string,
    weight: number,
    length: number,
    width: number,
    height: number,
  ): Promise<{ data: ShippingRate[] }> {
    const area = await this.prisma.shippingArea.findUnique({
      where: { id: destination.trim() },
    });

    if (!area) {
      throw new BadRequestException('Wilayah tujuan pengiriman tidak ditemukan');
    }

    const zone = area.zone || 'jawa';
    const base = ZONE_BASE_RATE[zone] || ZONE_BASE_RATE.jawa;

    const actualKg = Math.ceil(Math.max(1, weight) / 1000);
    const volKg = Math.ceil((Math.max(1, length) * Math.max(1, width) * Math.max(1, height)) / 6000);
    const billableKg = Math.max(1, actualKg, volKg);

    const data: ShippingRate[] = [
      {
        id: 'jne-reg',
        code: 'jne',
        name: 'JNE - REG',
        cost: roundToThousand(base.reg * billableKg),
        estimation: base.regDays,
      },
      {
        id: 'jne-yes',
        code: 'jne',
        name: 'JNE - YES',
        cost: roundToThousand(base.express * billableKg),
        estimation: base.expDays,
      },
      {
        id: 'jnt-ez',
        code: 'jnt',
        name: 'J&T - EZ',
        cost: roundToThousand(base.reg * 1.05 * billableKg),
        estimation: base.regDays,
      },
      {
        id: 'sicepat-reg',
        code: 'sicepat',
        name: 'SiCepat - REG',
        cost: roundToThousand(base.reg * 0.95 * billableKg),
        estimation: base.regDays,
      },
      {
        id: 'sicepat-best',
        code: 'sicepat',
        name: 'SiCepat - BEST',
        cost: roundToThousand(base.express * 0.95 * billableKg),
        estimation: base.expDays,
      },
      {
        id: 'anteraja-reg',
        code: 'anteraja',
        name: 'AnterAja - Reguler',
        cost: roundToThousand(base.reg * 0.92 * billableKg),
        estimation: base.regDays,
      },
      {
        id: 'ninja-standard',
        code: 'ninja',
        name: 'Ninja Xpress - Standard',
        cost: roundToThousand(base.reg * 0.98 * billableKg),
        estimation: base.regDays,
      },
    ];

    return { data };
  }

  async searchAreas(search: string) {
    const clean = (search || '').trim();
    if (clean.length < 3 || clean.length > 100) {
      return { data: [] };
    }

    const cacheKey = `area:${clean.toLowerCase()}`;
    const cached = this.areaCache.get<{ data: Array<{ id: string; name: string; label: string }> }>(cacheKey);
    if (cached) return cached;

    if (this.isMockMode()) {
      const areas = await this.prisma.shippingArea.findMany({
        where: {
          OR: [
            { name: { contains: clean, mode: 'insensitive' } },
            { city: { contains: clean, mode: 'insensitive' } },
            { province: { contains: clean, mode: 'insensitive' } },
            { postal_code: { contains: clean, mode: 'insensitive' } },
            { label: { contains: clean, mode: 'insensitive' } },
          ],
        },
        orderBy: [{ name: 'asc' }],
        take: 15,
      });

      const result = {
        data: areas.map((a) => ({
          id: a.id,
          name: a.label,
          label: a.label,
        })),
      };
      this.areaCache.set(cacheKey, result, 300_000);
      return result;
    }

    const apiKey = this.configService.getOrThrow<string>('BITESHIP_API_KEY');
    try {
      const url = `https://api.biteship.com/v1/maps/areas?countries=ID&input=${encodeURIComponent(clean)}&type=single`;
      const response = await fetch(url, {
        headers: { Authorization: apiKey },
        signal: AbortSignal.timeout(10000),
      });

      const result = (await response.json()) as {
        areas?: Array<{ id: string; name: string }>;
        error?: string;
      };

      if (!response.ok || !result.areas) {
        throw new BadGatewayException(result.error || 'Gagal mencari wilayah pengiriman');
      }

      const formatted = {
        data: result.areas.map((a) => ({
          id: a.id,
          name: a.name,
          label: a.name,
        })),
      };
      this.areaCache.set(cacheKey, formatted, 300_000);
      return formatted;
    } catch (err) {
      if (err instanceof BadGatewayException) throw err;
      this.logger.error('Biteship searchAreas exception:', err);
      throw new BadGatewayException('Layanan pencarian wilayah sedang tidak tersedia');
    }
  }
}
