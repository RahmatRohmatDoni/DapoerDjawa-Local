import * as crypto from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SkipThrottle } from '@nestjs/throttler';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthGuard } from '../../common/guards/auth.guard';
import { BiteshipWebhookPayload, CurrentUserPayload } from '../../types';
import { BiteshipService } from './biteship.service';
import { CreateBiteshipOrderDto } from './dto/create-order.dto';
import { TrackingDto } from './dto/tracking.dto';

class AdvanceMockShipmentDto {
  @IsUUID('4')
  orderId!: string;

  @IsIn(['picking_up', 'picked', 'in_transit', 'dropping_off', 'delivered', 'returned'])
  status!: 'picking_up' | 'picked' | 'in_transit' | 'dropping_off' | 'delivered' | 'returned';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

@Controller('biteship')
export class BiteshipController {
  constructor(
    private readonly biteshipService: BiteshipService,
    private readonly configService: ConfigService,
  ) {}

  @Post('order')
  @UseGuards(AuthGuard)
  @Roles('admin', 'owner')
  async createOrder(
    @Body() dto: CreateBiteshipOrderDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.biteshipService.createOrder(dto.orderId, user);
  }

  @Post('tracking')
  @UseGuards(AuthGuard)
  async trackPackage(@Body() dto: TrackingDto, @CurrentUser() user: CurrentUserPayload) {
    return this.biteshipService.trackPackage(dto.resi, dto.courier, user);
  }

  @Post('mock/advance')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  @Roles('admin', 'owner')
  async advanceMockShipment(
    @Body() dto: AdvanceMockShipmentDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.biteshipService.advanceMockShipment(dto.orderId, dto.status, dto.note, user);
  }

  @Post('webhook')
  @SkipThrottle()
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Body() body: BiteshipWebhookPayload,
    @Req() req: Request & { rawBody?: Buffer },
  ) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException('Payload webhook Biteship tidak valid');
    }
    if (Object.keys(body).length === 0) {
      return { success: true, message: 'Biteship webhook ping ok' };
    }
    if (body.order_id !== undefined && typeof body.order_id !== 'string') {
      throw new BadRequestException('order_id harus berupa string');
    }
    if (body.status !== undefined && typeof body.status !== 'string') {
      throw new BadRequestException('status harus berupa string');
    }

    const webhookSecret = this.configService.get<string>('BITESHIP_WEBHOOK_SECRET', '').trim();
    const shippingProvider = (this.configService.get<string>('SHIPPING_PROVIDER', 'mock') || 'mock')
      .trim()
      .toLowerCase();
    const signature = (req.headers['x-biteship-signature'] as string | undefined)?.trim() || '';

    if (webhookSecret && (signature || shippingProvider !== 'biteship')) {
      if (!signature || !this.verifySignature(signature, webhookSecret, req.rawBody, body)) {
        throw new ForbiddenException('Invalid Biteship webhook signature');
      }
      return this.biteshipService.handleWebhook(body);
    }

    if (!body.order_id) {
      return { success: true, message: 'Webhook ping diterima' };
    }
    const verified = await this.biteshipService.verifyWebhookViaApi(body.order_id);
    return this.biteshipService.handleWebhook({
      ...body,
      status: verified.status,
      waybill_id: verified.waybill_id,
    });
  }

  @Get('webhook')
  @SkipThrottle()
  webhookHealthCheck() {
    return { success: true, message: 'Biteship webhook endpoint aktif (local)' };
  }

  private verifySignature(
    headerSig: string,
    secret: string,
    rawBody: Buffer | undefined,
    body: BiteshipWebhookPayload,
  ): boolean {
    const rawHeader = headerSig.trim();
    const rawHeaderBuf = Buffer.from(rawHeader, 'utf8');
    const secretBuf = Buffer.from(secret, 'utf8');
    if (rawHeaderBuf.length === secretBuf.length && crypto.timingSafeEqual(rawHeaderBuf, secretBuf)) {
      return true;
    }

    const cleanSig = rawHeader.replace(/^sha256=/i, '').trim().toLowerCase();
    const rawPayload = rawBody ? rawBody.toString('utf8') : JSON.stringify(body);
    const hmacHex = crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');

    const sigBuf = Buffer.from(cleanSig, 'utf8');
    const hmacBuf = Buffer.from(hmacHex, 'utf8');
    if (sigBuf.length === hmacBuf.length && crypto.timingSafeEqual(sigBuf, hmacBuf)) {
      return true;
    }

    return false;
  }
}
