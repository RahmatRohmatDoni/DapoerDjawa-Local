import {
  Controller,
  Delete,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Roles } from '../decorators/roles.decorator';
import { AuthGuard } from '../guards/auth.guard';
import { StorageBucket, StorageService } from './storage.service';

const MAX_FILE_SIZE = 5 * 1024 * 1024;

@Controller('admin/uploads')
@UseGuards(AuthGuard)
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Post('foto-produk')
  @Roles('admin', 'owner')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_FILE_SIZE },
    }),
  )
  async uploadProductImage(@UploadedFile() file: Express.Multer.File) {
    const saved = await this.storageService.saveImage('foto-produk', file);
    return { success: true, ...saved };
  }

  @Post('banners')
  @Roles('owner')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_FILE_SIZE },
    }),
  )
  async uploadBannerImage(@UploadedFile() file: Express.Multer.File) {
    const saved = await this.storageService.saveImage('banners', file);
    return { success: true, ...saved };
  }

  @Delete('foto-produk/:filename')
  @Roles('admin', 'owner')
  async deleteProductUpload(@Param('filename') filename: string) {
    await this.storageService.deleteFileIfUnused('foto-produk', filename);
    return { success: true };
  }

  @Delete('banners/:filename')
  @Roles('owner')
  async deleteBannerUpload(@Param('filename') filename: string) {
    await this.storageService.deleteFileIfUnused('banners', filename);
    return { success: true };
  }
}
