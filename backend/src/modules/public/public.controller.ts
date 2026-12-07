import { Controller, Get, Param, Query } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PublicService } from './public.service';

@SkipThrottle()
@Controller('public')
export class PublicController {
  constructor(private readonly publicService: PublicService) {}

  @Get('storefront')
  async getStorefront() {
    return this.publicService.getStorefront();
  }

  @Get('banners')
  async getBanners() {
    const data = await this.publicService.getActiveBanners();
    return { data };
  }

  @Get('products')
  async getProducts(
    @Query('exclude') exclude?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedLimit = limit ? Number(limit) : undefined;
    const data = await this.publicService.getProducts(exclude, parsedLimit);
    return { data };
  }

  @Get('products/:idOrSlug')
  async getProduct(@Param('idOrSlug') idOrSlug: string) {
    return this.publicService.getProductByIdOrSlug(idOrSlug);
  }
}
