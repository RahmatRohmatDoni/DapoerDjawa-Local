import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthGuard } from '../../common/guards/auth.guard';
import { CurrentUserPayload } from '../../types';
import { CheckoutDto } from './dto/checkout.dto';
import { FinalizeOrderDto } from './dto/finalize-order.dto';
import { OrdersService } from './orders.service';

@Controller('orders')
@UseGuards(AuthGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  async getUserOrders(@CurrentUser() user: CurrentUserPayload) {
    return this.ordersService.getUserOrders(user.id);
  }

  @Get('validate-promo')
  async validatePromo(
    @Query('code') code: unknown,
    @Query('subtotal') subtotal: unknown,
  ) {
    if (typeof code !== 'string' || typeof subtotal !== 'string') {
      throw new BadRequestException('Kode promo atau subtotal tidak valid');
    }
    const cleanCode = code.trim();
    const numericSubtotal = Number(subtotal);
    if (!cleanCode || cleanCode.length > 50) {
      throw new BadRequestException('Kode promo tidak valid');
    }
    if (!Number.isFinite(numericSubtotal) || numericSubtotal <= 0) {
      throw new BadRequestException('Subtotal tidak valid');
    }
    return this.ordersService.validatePromo(cleanCode, numericSubtotal);
  }

  @Get(':id')
  async getUserOrderById(
    @Param('id', ParseUUIDPipe) orderId: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.ordersService.getUserOrderById(orderId, user.id);
  }

  @Post('checkout')
  @HttpCode(HttpStatus.CREATED)
  async checkout(@Body() dto: CheckoutDto, @CurrentUser() user: CurrentUserPayload) {
    return this.ordersService.checkout(user.id, dto.promoCode);
  }

  @Patch(':id/finalize')
  async finalizeOrder(
    @Param('id', ParseUUIDPipe) orderId: string,
    @Body() dto: FinalizeOrderDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.ordersService.finalizeOrder(orderId, user.id, dto);
  }

  @Patch(':id/cancel')
  async cancelOrder(
    @Param('id', ParseUUIDPipe) orderId: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.ordersService.cancelOrder(orderId, user.id);
  }
}
