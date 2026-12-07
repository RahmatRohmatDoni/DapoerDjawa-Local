import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthGuard } from '../../common/guards/auth.guard';
import { CurrentUserPayload, MidtransWebhookPayload } from '../../types';
import { TokenizeDto } from './dto/tokenize.dto';
import { PaymentService } from './payment.service';

class SimulateMockPaymentDto {
  @IsUUID('4')
  order_id!: string;

  @IsIn(['settlement', 'pending', 'expire', 'cancel', 'refund'])
  status!: 'settlement' | 'pending' | 'expire' | 'cancel' | 'refund';

  @IsOptional()
  @IsString()
  payment_type?: string;
}

@Controller('payment')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post('tokenize')
  @UseGuards(AuthGuard)
  async createToken(@Body() dto: TokenizeDto, @CurrentUser() user: CurrentUserPayload) {
    return this.paymentService.createSnapToken(dto.order_id, user.id);
  }

  @Post('mock/simulate')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  async simulateMockPayment(
    @Body() dto: SimulateMockPaymentDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.paymentService.simulateMockPayment(
      dto.order_id,
      dto.status,
      dto.status === 'refund' ? dto.payment_type || '' : dto.payment_type || 'qris',
      user,
    );
  }

  @Post('webhook')
  @SkipThrottle()
  @HttpCode(HttpStatus.OK)
  async handleWebhook(@Body() body: Record<string, unknown>) {
    return this.paymentService.handleWebhook(body as unknown as MidtransWebhookPayload);
  }

  @Get('webhook')
  @SkipThrottle()
  webhookHealthCheck() {
    return { success: true, message: 'Midtrans webhook endpoint aktif (local)' };
  }
}
