import * as os from 'node:os';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

import { EventsService } from '../events/events.service';
import { MailService, escapeHtml } from '../mail/mail.service';
import { StorageController } from './storage.controller';
import { StorageService } from './storage.service';

describe('Common local services (Storage, Events, Mail)', () => {
  describe('StorageService', () => {
    let tmpDir: string;
    let service: StorageService;
    let controller: StorageController;
    let prisma: {
      produkVarian: { count: jest.Mock };
      produk: { count: jest.Mock };
      orderItem: { count: jest.Mock };
      heroBanner: { count: jest.Mock };
    };

    const pngBuffer = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);

    beforeEach(async () => {
      tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dd-storage-'));
      prisma = {
        produkVarian: { count: jest.fn().mockResolvedValue(0) },
        produk: { count: jest.fn().mockResolvedValue(0) },
        orderItem: { count: jest.fn().mockResolvedValue(0) },
        heroBanner: { count: jest.fn().mockResolvedValue(0) },
      };
      const configService = {
        get: jest.fn((key: string, fallback?: string) => (key === 'UPLOAD_DIR' ? tmpDir : fallback)),
      } as unknown as ConfigService;
      service = new StorageService(configService, prisma as any);
      controller = new StorageController(service);
    });

    afterEach(async () => {
      await fs.rm(tmpDir, { recursive: true, force: true });
    });

    it('saves valid PNG magic-bytes, blocks SVG/invalid filenames, and deletes unused files', async () => {
      const saved = await service.saveImage('foto-produk', {
        buffer: pngBuffer,
        size: pngBuffer.length,
      } as Express.Multer.File);

      expect(saved.url).toMatch(/^\/uploads\/foto-produk\/produk-.*\.png$/);

      const svgBuffer = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
      await expect(
        service.saveImage('foto-produk', {
          buffer: svgBuffer,
          size: svgBuffer.length,
        } as Express.Multer.File),
      ).rejects.toThrow(BadRequestException);

      await expect(service.deleteFile('foto-produk', '../evil.png')).rejects.toThrow(BadRequestException);
      await expect(service.deleteFile('foto-produk', '.')).rejects.toThrow(BadRequestException);
      await expect(service.deleteFile('foto-produk', 'foo.png:bar')).rejects.toThrow(BadRequestException);
      await expect(service.deleteFile('foto-produk', 'evil.svg')).rejects.toThrow(BadRequestException);
      await expect(service.deleteFile('foto-produk', 'a..b.png')).rejects.toThrow(BadRequestException);

      await service.deleteProductImagesIfUnused([saved.url]);
      await expect(fs.access(path.join(tmpDir, 'foto-produk', saved.filename))).rejects.toThrow();
    });

    it('restricts parseLocalUrl to relative /uploads paths or local host URLs only', () => {
      expect(service.parseLocalUrl('/uploads/foto-produk/produk-1.png')).toEqual({
        bucket: 'foto-produk',
        filename: 'produk-1.png',
      });
      expect(service.parseLocalUrl('http://localhost:3001/uploads/banners/banner_1.webp')).toEqual({
        bucket: 'banners',
        filename: 'banner_1.webp',
      });
      expect(service.parseLocalUrl('https://evil.example/uploads/foto-produk/produk-1.png')).toBeNull();
      expect(service.parseLocalUrl('/uploads/foto-produk/../../etc/passwd.png')).toBeNull();
      expect(service.parseLocalUrl('/uploads/foto-produk/bad.svg')).toBeNull();
    });

    it('keeps product image when referenced in produkVarian, produk.foto_2, or orderItem.product_image', async () => {
      const saved = await service.saveImage('foto-produk', {
        buffer: pngBuffer,
        size: pngBuffer.length,
      } as Express.Multer.File);

      prisma.orderItem.count.mockResolvedValueOnce(1);
      await service.deleteProductImagesIfUnused([saved.url]);
      await expect(fs.access(path.join(tmpDir, 'foto-produk', saved.filename))).resolves.toBeUndefined();

      expect(prisma.produkVarian.count).toHaveBeenCalledWith({
        where: {
          OR: [
            { img: { endsWith: `/uploads/foto-produk/${saved.filename}` } },
            { foto_2: { endsWith: `/uploads/foto-produk/${saved.filename}` } },
            { foto_3: { endsWith: `/uploads/foto-produk/${saved.filename}` } },
          ],
        },
      });
      expect(prisma.produk.count).toHaveBeenCalledWith({
        where: { foto_2: { endsWith: `/uploads/foto-produk/${saved.filename}` } },
      });
      expect(prisma.orderItem.count).toHaveBeenCalledWith({
        where: { product_image: { endsWith: `/uploads/foto-produk/${saved.filename}` } },
      });
    });

    it('keeps banner image when still referenced by heroBanner and deletes when unused', async () => {
      const saved = await service.saveImage('banners', {
        buffer: pngBuffer,
        size: pngBuffer.length,
      } as Express.Multer.File);

      prisma.heroBanner.count.mockResolvedValueOnce(1);
      await service.deleteBannerImage(saved.url);
      await expect(fs.access(path.join(tmpDir, 'banners', saved.filename))).resolves.toBeUndefined();

      prisma.heroBanner.count.mockResolvedValueOnce(0);
      await service.deleteBannerImage(saved.url);
      await expect(fs.access(path.join(tmpDir, 'banners', saved.filename))).rejects.toThrow();
    });

    it('blocks direct StorageController delete when file is referenced in DB', async () => {
      const savedProd = await service.saveImage('foto-produk', {
        buffer: pngBuffer,
        size: pngBuffer.length,
      } as Express.Multer.File);
      const savedBanner = await service.saveImage('banners', {
        buffer: pngBuffer,
        size: pngBuffer.length,
      } as Express.Multer.File);

      prisma.produkVarian.count.mockResolvedValueOnce(1);
      await expect(controller.deleteProductUpload(savedProd.filename)).rejects.toThrow(ConflictException);
      await expect(fs.access(path.join(tmpDir, 'foto-produk', savedProd.filename))).resolves.toBeUndefined();

      prisma.heroBanner.count.mockResolvedValueOnce(1);
      await expect(controller.deleteBannerUpload(savedBanner.filename)).rejects.toThrow(ConflictException);
      await expect(fs.access(path.join(tmpDir, 'banners', savedBanner.filename))).resolves.toBeUndefined();

      await expect(controller.deleteProductUpload(savedProd.filename)).resolves.toEqual({ success: true });
      await expect(controller.deleteBannerUpload(savedBanner.filename)).resolves.toEqual({ success: true });
    });
  });

  describe('EventsService', () => {
    it('broadcasts order updates to matching user stream and admin stream', async () => {
      const events = new EventsService();
      const userPromise = firstValueFrom(events.streamForUser('user-1'));
      const adminPromise = firstValueFrom(events.streamForAdmin('admin-1'));

      events.emitOrderUpdate('order-99', 'user-1', 'paid');

      const [userEv, adminEv] = await Promise.all([userPromise, adminPromise]);
      expect(userEv.type).toBe('order_updated');
      expect(userEv.data.orderId).toBe('order-99');
      expect(adminEv.data.status).toBe('paid');
      events.onModuleDestroy();
    });

    it('emits initial ping immediately so SSE headers flush without waiting 25s', async () => {
      const events = new EventsService();
      const ev = await firstValueFrom(events.streamForUser('user-ping'));
      expect(ev.type).toBe('ping');
      expect(typeof ev.data.ts).toBe('number');
      events.onModuleDestroy();
    });

    it('completes user and admin streams on disconnectUser() and onModuleDestroy()', () => {
      const events = new EventsService();
      let userCompleted = false;
      let adminCompleted = false;
      let otherCompleted = false;

      const subUser = events.streamForUser('user-1').subscribe({
        complete: () => {
          userCompleted = true;
        },
      });
      const subAdmin = events.streamForAdmin('user-1').subscribe({
        complete: () => {
          adminCompleted = true;
        },
      });
      const subOther = events.streamForUser('user-2').subscribe({
        complete: () => {
          otherCompleted = true;
        },
      });

      events.disconnectUser('user-1');
      expect(userCompleted).toBe(true);
      expect(adminCompleted).toBe(true);
      expect(otherCompleted).toBe(false);

      events.onModuleDestroy();
      expect(otherCompleted).toBe(true);

      subUser.unsubscribe();
      subAdmin.unsubscribe();
      subOther.unsubscribe();
    });
  });

  describe('MailService', () => {
    it('logs to console preview and escapes HTML in nama and URLs across email templates', async () => {
      const configService = {
        get: jest.fn((key: string, fallback?: string) => (key === 'MAIL_DRIVER' ? 'console' : fallback)),
      } as unknown as ConfigService;
      const mail = new MailService(configService);
      const sendSpy = jest.spyOn(mail, 'sendMail');

      const res = await mail.sendMail({
        to: 'test@gmail.com',
        subject: 'Hello',
        text: 'Body',
        html: '<p>Body</p>',
      });
      expect(res).toEqual({ delivered: false, channel: 'console' });

      expect(escapeHtml(`<script>"&'</script>`)).toBe('&lt;script&gt;&quot;&amp;&#39;&lt;/script&gt;');

      await mail.sendOtpEmail('test@gmail.com', '<img src=x onerror=alert(1)>', '123456');
      expect(sendSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          html: expect.stringContaining('&lt;img src=x onerror=alert(1)&gt;'),
        }),
      );
      expect(sendSpy.mock.calls.at(-1)?.[0].html).not.toContain('<img src=x');

      await mail.sendPasswordResetEmail(
        'test@gmail.com',
        '<b>Evil</b>',
        'http://localhost:3000/reset?a=1&b="2"',
      );
      const resetHtml = sendSpy.mock.calls.at(-1)?.[0].html || '';
      expect(resetHtml).toContain('&lt;b&gt;Evil&lt;/b&gt;');
      expect(resetHtml).toContain('http://localhost:3000/reset?a=1&amp;b=&quot;2&quot;');
      expect(resetHtml).not.toContain('<b>Evil</b>');

      await mail.sendAdminInviteEmail(
        'test@gmail.com',
        '<a href="https://phish.test">Click</a>',
        'http://localhost:3000/invite?t=1&x=2',
      );
      const inviteHtml = sendSpy.mock.calls.at(-1)?.[0].html || '';
      expect(inviteHtml).toContain('&lt;a href=&quot;https://phish.test&quot;&gt;Click&lt;/a&gt;');
      expect(inviteHtml).toContain('http://localhost:3000/invite?t=1&amp;x=2');
    });
  });
});
