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
import { CreateAddressDto, UpdateAddressDto, UpdateProfileDto } from './dto/profile.dto';
import { ProfileService } from './profile.service';

@Controller()
@UseGuards(AuthGuard)
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Get('profile')
  async getProfile(@CurrentUser() user: CurrentUserPayload) {
    const data = await this.profileService.getProfile(user.id);
    return { data };
  }

  @Patch('profile')
  async updateProfile(@CurrentUser() user: CurrentUserPayload, @Body() dto: UpdateProfileDto) {
    return this.profileService.updateProfile(user.id, dto);
  }

  @Get('addresses')
  async getAddresses(@CurrentUser() user: CurrentUserPayload) {
    const data = await this.profileService.getAddresses(user.id);
    return { data };
  }

  @Post('addresses')
  @HttpCode(HttpStatus.CREATED)
  async createAddress(@CurrentUser() user: CurrentUserPayload, @Body() dto: CreateAddressDto) {
    const data = await this.profileService.createAddress(user.id, dto);
    return { success: true, data };
  }

  @Patch('addresses/:id')
  async updateAddress(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAddressDto,
  ) {
    const data = await this.profileService.updateAddress(user.id, id, dto);
    return { success: true, data };
  }

  @Patch('addresses/:id/default')
  async setDefaultAddress(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.profileService.setDefaultAddress(user.id, id);
  }

  @Delete('addresses/:id')
  async deleteAddress(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.profileService.deleteAddress(user.id, id);
  }
}
