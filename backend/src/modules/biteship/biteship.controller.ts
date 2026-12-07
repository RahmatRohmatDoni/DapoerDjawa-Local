import * as crypto from 'crypto';

import { Body, Controller, ForbiddenException, Get, Headers, HttpCode, HttpStatus, Logger, Post, Req, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SkipThrottle } from '@nestjs/throttler';

import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthGuard } from '../../common/guards/auth.guard';
import { BiteshipWebhookPayload, CurrentUserPayload } from '../../types';
import { BiteshipService } from './biteship.service';
import { CreateBiteshipOrderDto } from './dto/create-order.dto';
import { TrackingDto } from './dto/tracking.dto';

@Controller('biteship')
export class BiteshipController {
  constructor(
    private biteshipService: BiteshipService,
    private configService: ConfigService,
  ) {}

  @Post('order')
  @UseGuards(AuthGuard)
  @Roles('admin', 'owner')
  async createOrder(@Body() dto: CreateBiteshipOrderDto, @CurrentUser() user: CurrentUserPayload) {
    return this.biteshipService.createOrder(dto.orderId.trim(), user);
  }

  @Post('tracking')
  @UseGuards(AuthGuard)
  async trackPackage(@Body() dto: TrackingDto, @CurrentUser() user: CurrentUserPayload) {
    return this.biteshipService.trackPackage(dto.resi, dto.courier, user.id);
  }

  private readonly logger = new Logger(BiteshipController.name);

  @Post('webhook')
  @SkipThrottle()
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Body() body: Record<string, any>,
    @Headers('x-biteship-signature') signature?: string,
    @Req() req?: { rawBody?: Buffer | string },
  ) {
    // Biteship sends empty body ping on webhook installation — respond OK immediately
    if (!body || Object.keys(body).length === 0) {
      return { success: true, message: 'Webhook endpoint is active' };
    }

    const webhookSecret = this.configService.get<string>('BITESHIP_WEBHOOK_SECRET')?.trim();
    let verifiedPayload: BiteshipWebhookPayload = body as BiteshipWebhookPayload;

    if (webhookSecret) {
      // When webhook secret is configured, always require a valid signature (never allow header omission)
      if (!signature) {
        throw new ForbiddenException('Webhook signature tidak valid');
      }
      this.verifyWebhookSignature(String(signature), body, webhookSecret, req?.rawBody);
    } else if (body.order_id) {
      verifiedPayload = await this.biteshipService.verifyWebhookViaApi(body as BiteshipWebhookPayload);
    } else {
      throw new ForbiddenException('Webhook signature tidak valid');
    }

    return this.biteshipService.handleWebhook(verifiedPayload);
  }

  @Get('webhook')
  @SkipThrottle()
  webhookHealthCheck() {
    return { success: true, message: 'Biteship webhook endpoint aktif' };
  }

  private timingSafeEqualStr(a: string, b: string): boolean {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  private verifyWebhookSignature(
    signature: string,
    body: Record<string, unknown>,
    webhookSecret: string,
    rawBody?: Buffer | string,
  ): void {
    if (!signature) throw new ForbiddenException('Webhook signature tidak valid');

    const rawPayload = rawBody
      ? (Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody))
      : JSON.stringify(body);

    const expectedHmac = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawPayload, 'utf8')
      .digest('hex');

    const normalizedSig = signature.trim().replace(/^sha256=/i, '');
    const hmacValid = this.timingSafeEqualStr(normalizedSig.toLowerCase(), expectedHmac.toLowerCase());
    const tokenValid = this.timingSafeEqualStr(signature, webhookSecret);

    if (!hmacValid && !tokenValid) {
      throw new ForbiddenException('Webhook signature tidak valid');
    }
  }
}
