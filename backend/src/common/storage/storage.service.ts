import * as crypto from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';

export type StorageBucket = 'foto-produk' | 'banners';

const ALLOWED_BUCKETS: readonly StorageBucket[] = ['foto-produk', 'banners'];
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp)$/i;
const RELATIVE_UPLOAD_RE = /^\/uploads\/(foto-produk|banners)\/([a-zA-Z0-9._-]+)$/;
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function detectImageExtension(buffer: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buffer.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly uploadRoot: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const dir = this.configService.get<string>('UPLOAD_DIR', 'uploads');
    this.uploadRoot = path.isAbsolute(dir) ? dir : path.resolve(process.cwd(), dir);
  }

  getUploadRoot(): string {
    return this.uploadRoot;
  }

  async saveImage(
    bucket: StorageBucket,
    file: Express.Multer.File | undefined,
  ): Promise<{ url: string; filename: string; bucket: StorageBucket }> {
    if (!ALLOWED_BUCKETS.includes(bucket)) {
      throw new BadRequestException('Bucket upload tidak valid');
    }
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('File gambar wajib diunggah');
    }
    if (file.size > MAX_UPLOAD_BYTES || file.buffer.length > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('Ukuran gambar maksimal 5MB');
    }

    const ext = detectImageExtension(file.buffer);
    if (!ext) {
      throw new BadRequestException('Format gambar tidak didukung. Hanya PNG, JPG/JPEG, dan WebP yang diizinkan');
    }

    const prefix = bucket === 'banners' ? 'banner' : 'produk';
    const filename = `${prefix}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const bucketDir = path.join(this.uploadRoot, bucket);
    await fs.mkdir(bucketDir, { recursive: true });
    await fs.writeFile(path.join(bucketDir, filename), file.buffer);

    return {
      url: `/uploads/${bucket}/${filename}`,
      filename,
      bucket,
    };
  }

  private validateAndResolvePath(bucket: StorageBucket, filename: string): string {
    if (!ALLOWED_BUCKETS.includes(bucket)) {
      throw new BadRequestException('Bucket tidak valid');
    }
    if (
      typeof filename !== 'string' ||
      !SAFE_FILENAME_RE.test(filename) ||
      filename.includes('..') ||
      path.basename(filename) !== filename
    ) {
      throw new BadRequestException('Nama file tidak valid');
    }

    const bucketDir = path.resolve(this.uploadRoot, bucket);
    const fullPath = path.resolve(bucketDir, filename);
    const relative = path.relative(bucketDir, fullPath);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || relative !== filename) {
      throw new BadRequestException('Nama file tidak valid');
    }
    return fullPath;
  }

  private isLocalHostUrl(parsed: URL): boolean {
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (LOCAL_HOSTNAMES.has(host)) {
      return true;
    }

    const configuredUrls = [
      this.configService.get<string>('FRONTEND_URL', ''),
      this.configService.get<string>('BACKEND_URL', ''),
      this.configService.get<string>('API_URL', ''),
    ]
      .filter(Boolean)
      .flatMap((raw) => raw.split(','))
      .map((u) => u.trim())
      .filter(Boolean);

    for (const rawUrl of configuredUrls) {
      try {
        if (new URL(rawUrl).hostname.toLowerCase() === host) {
          return true;
        }
      } catch {
        // Ignore malformed configured URLs
      }
    }
    return false;
  }

  async deleteFile(bucket: StorageBucket, filename: string): Promise<void> {
    const fullPath = this.validateAndResolvePath(bucket, filename);
    try {
      await fs.unlink(fullPath);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== 'ENOENT') {
        this.logger.warn(`Gagal menghapus file lokal ${bucket}/${filename}: ${String(err)}`);
      }
    }
  }

  parseLocalUrl(url: string | null | undefined): { bucket: StorageBucket; filename: string } | null {
    if (!url || typeof url !== 'string') return null;
    const trimmed = url.trim();
    if (!trimmed) return null;

    let pathname = trimmed;
    if (/^https?:\/\//i.test(trimmed)) {
      try {
        const parsed = new URL(trimmed);
        if (!this.isLocalHostUrl(parsed)) return null;
        pathname = parsed.pathname;
      } catch {
        return null;
      }
    }

    const match = pathname.match(RELATIVE_UPLOAD_RE);
    if (!match) return null;

    const bucket = match[1] as StorageBucket;
    const filename = match[2];
    if (!SAFE_FILENAME_RE.test(filename) || filename.includes('..')) {
      return null;
    }

    return { bucket, filename };
  }

  async countProductImageReferences(filename: string): Promise<number> {
    const suffix = `/uploads/foto-produk/${filename}`;
    const [variantCount, productCount, orderItemCount] = await Promise.all([
      this.prisma.produkVarian.count({
        where: {
          OR: [
            { img: { endsWith: suffix } },
            { foto_2: { endsWith: suffix } },
            { foto_3: { endsWith: suffix } },
          ],
        },
      }),
      this.prisma.produk.count({
        where: { foto_2: { endsWith: suffix } },
      }),
      this.prisma.orderItem.count({
        where: { product_image: { endsWith: suffix } },
      }),
    ]);
    return variantCount + productCount + orderItemCount;
  }

  async countBannerImageReferences(filename: string): Promise<number> {
    const suffix = `/uploads/banners/${filename}`;
    return this.prisma.heroBanner.count({
      where: { image_url: { endsWith: suffix } },
    });
  }

  async deleteFileIfUnused(bucket: StorageBucket, filename: string): Promise<void> {
    this.validateAndResolvePath(bucket, filename);
    const refCount =
      bucket === 'foto-produk'
        ? await this.countProductImageReferences(filename)
        : await this.countBannerImageReferences(filename);

    if (refCount > 0) {
      throw new ConflictException('Gambar masih digunakan dan tidak dapat dihapus langsung');
    }

    await this.deleteFile(bucket, filename);
  }

  async deleteProductImagesIfUnused(urls: Array<string | null | undefined>): Promise<void> {
    const filenames = new Set<string>();
    for (const url of urls) {
      const parsed = this.parseLocalUrl(url);
      if (parsed && parsed.bucket === 'foto-produk') {
        filenames.add(parsed.filename);
      }
    }

    for (const filename of filenames) {
      try {
        const refCount = await this.countProductImageReferences(filename);
        if (refCount === 0) {
          await this.deleteFile('foto-produk', filename);
        }
      } catch (err) {
        this.logger.warn(`Gagal cek referensi gambar ${filename}: ${String(err)}`);
      }
    }
  }

  async deleteBannerImage(url: string | null | undefined): Promise<void> {
    const parsed = this.parseLocalUrl(url);
    if (!parsed || parsed.bucket !== 'banners') return;
    try {
      const refCount = await this.countBannerImageReferences(parsed.filename);
      if (refCount === 0) {
        await this.deleteFile('banners', parsed.filename);
      }
    } catch (err) {
      this.logger.warn(`Gagal cek referensi banner ${parsed.filename}: ${String(err)}`);
    }
  }
}
