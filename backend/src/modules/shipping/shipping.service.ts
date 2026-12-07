import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { MemoryCache } from '../../common/utils/cache.util';

interface BiteshipPricing {
  courier_code: string;
  courier_service_name: string;
  price: number;
  shipment_duration_range: string;
  shipment_duration_unit: string;
}

interface BiteshipArea {
  id: string;
  name: string;
  administrative_division_level_1_name: string;
  administrative_division_level_2_name: string;
}

@Injectable()
export class ShippingService {
  private readonly logger = new Logger(ShippingService.name);
  private readonly cache = new MemoryCache();

  constructor(private configService: ConfigService) {}

  async getRates(destination: string, weight?: number, length?: number, width?: number, height?: number, itemValue?: number) {
    const trimmedDestination = typeof destination === 'string' ? destination.trim() : '';
    if (!trimmedDestination) return { data: [] };

    const biteshipApiKey = this.configService.getOrThrow<string>('BITESHIP_API_KEY');
    const payload = {
      origin_area_id: this.configService.get('BITESHIP_ORIGIN_AREA_ID', ''),
      destination_area_id: trimmedDestination,
      couriers: 'jne,jnt,sicepat,anteraja,ninja',
      items: [{
        name: 'Pesanan Produk',
        description: 'Produk DapoerDjawa',
        value: itemValue ?? 50000,
        length: length ?? 14,
        width: width ?? 14,
        height: height ?? 11,
        weight: weight ?? 470,
      }],
    };

    try {
      const response = await fetch('https://api.biteship.com/v1/rates/couriers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: biteshipApiKey },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        this.logger.error(`Biteship Rates Fetch Failed: Status ${response.status}`);
        return { data: [], error: 'Gagal memuat ongkos kirim' };
      }

      const result = (await response.json().catch(() => null)) as { pricing?: unknown } | null;
      if (!result) {
        this.logger.error('Biteship Rates returned invalid non-JSON response');
        throw new BadGatewayException('Layanan pengiriman mengembalikan respons tidak valid');
      }
      const pricingList = Array.isArray(result.pricing) ? (result.pricing as BiteshipPricing[]) : [];
      return {
        data: pricingList.map(
          ({ courier_code, courier_service_name, price, shipment_duration_range, shipment_duration_unit }: BiteshipPricing) => {
            const safeCode = String(courier_code || '');
            const safeService = String(courier_service_name || '');
            return {
              id: `${safeCode}-${safeService.replace(/\s+/g, '')}`,
              code: safeCode,
              name: `${safeCode.toUpperCase()} - ${safeService}`,
              cost: price,
              estimation: `${shipment_duration_range} ${shipment_duration_unit}`,
            };
          },
        ),
      };
    } catch (err) {
      if (err instanceof BadGatewayException) throw err;
      if (err instanceof DOMException && (err.name === 'AbortError' || err.name === 'TimeoutError')) {
        throw new BadGatewayException('Layanan pengiriman tidak merespons, coba lagi nanti');
      }
      throw new BadGatewayException('Gagal menghubungi layanan pengiriman');
    }
  }

  async searchAreas(search: string) {
    const normalizedSearch = typeof search === 'string' ? search.trim() : '';
    if (normalizedSearch.length < 3 || normalizedSearch.length > 100) return { data: [] };

    const cacheKey = `area:${normalizedSearch.toLowerCase()}`;
    const cached = this.cache.get<{ data: unknown[] }>(cacheKey);
    if (cached) return cached;

    const biteshipApiKey = this.configService.getOrThrow<string>('BITESHIP_API_KEY');
    try {
      const response = await fetch(
        `https://api.biteship.com/v1/maps/areas?countries=ID&input=${encodeURIComponent(normalizedSearch)}&type=single`,
        { method: 'GET', headers: { Authorization: biteshipApiKey }, signal: AbortSignal.timeout(10000) },
      );
      if (!response.ok) {
        this.logger.error(`Biteship Area Fetch Failed: Status ${response.status}`);
        return { data: [], error: 'Gagal memuat wilayah' };
      }

      const result = (await response.json().catch(() => null)) as { areas?: unknown } | null;
      if (!result) {
        this.logger.error('Biteship Areas returned invalid non-JSON response');
        throw new BadGatewayException('Layanan pengiriman mengembalikan respons tidak valid');
      }
      const areasList = Array.isArray(result.areas) ? (result.areas as BiteshipArea[]) : [];
      const mapped = {
        data: areasList.map(
          ({ id, name, administrative_division_level_1_name, administrative_division_level_2_name }: BiteshipArea) => ({
            id,
            name,
            label: `${name}, ${administrative_division_level_2_name}, ${administrative_division_level_1_name}`,
          }),
        ),
      };
      this.cache.set(cacheKey, mapped, 300000);
      return mapped;
    } catch (err) {
      if (err instanceof BadGatewayException) throw err;
      if (err instanceof DOMException && (err.name === 'AbortError' || err.name === 'TimeoutError')) {
        throw new BadGatewayException('Layanan pengiriman tidak merespons, coba lagi nanti');
      }
      throw new BadGatewayException('Gagal menghubungi layanan pengiriman');
    }
  }
}
