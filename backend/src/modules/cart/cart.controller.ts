import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthGuard } from '../../common/guards/auth.guard';
import { CurrentUserPayload } from '../../types';
import { CartService } from './cart.service';
import { AddCartItemDto, UpdateCartItemDto } from './dto/cart.dto';

@Controller('cart')
@UseGuards(AuthGuard)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  async getCart(@CurrentUser() user: CurrentUserPayload) {
    const data = await this.cartService.getCart(user.id);
    return { data };
  }

  @Get('count')
  async getCartCount(@CurrentUser() user: CurrentUserPayload) {
    return this.cartService.getCartCount(user.id);
  }

  @Post('items')
  @HttpCode(HttpStatus.CREATED)
  async addItem(@CurrentUser() user: CurrentUserPayload, @Body() dto: AddCartItemDto) {
    return this.cartService.addItem(user.id, dto);
  }

  @Patch('items/:id')
  async updateItem(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCartItemDto,
  ) {
    return this.cartService.updateItem(user.id, id, dto);
  }

  @Delete('items/:id')
  async removeItem(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cartService.removeItem(user.id, id);
  }

  @Delete()
  async clearCart(@CurrentUser() user: CurrentUserPayload) {
    return this.cartService.clearCart(user.id);
  }
}
