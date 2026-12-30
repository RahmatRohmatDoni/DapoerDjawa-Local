import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { EventsService } from '../../common/events/events.service';
import { MailService } from '../../common/mail/mail.service';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CurrentUserPayload } from '../../types';
import { AuditService } from '../audit/audit.service';
import { PaymentService } from '../payment/payment.service';
import { AdminService } from './admin.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

describe('AdminService', () => {
  let service: AdminService;
  let prisma: {
    user: { findMany: jest.Mock; findUnique: jest.Mock; create: jest.Mock; update: jest.Mock };
    adminInvite: { create: jest.Mock; deleteMany: jest.Mock };
    authSession: { updateMany: jest.Mock };
    order: { findMany: jest.Mock; findUnique: jest.Mock; count: jest.Mock; updateMany: jest.Mock };
    produk: { findMany: jest.Mock; findFirst: jest.Mock; findUnique: jest.Mock; create: jest.Mock; update: jest.Mock; delete: jest.Mock };
    produkVarian: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      delete: jest.Mock;
      count: jest.Mock;
    };
    promoCode: { updateMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let auditService: { log: jest.Mock };
  let mailService: { sendAdminInviteEmail: jest.Mock };
  let storageService: { deleteProductImagesIfUnused: jest.Mock };
  let eventsService: { emitOrderUpdate: jest.Mock; disconnectUser: jest.Mock };
  let paymentService: { cancelMidtransTransaction: jest.Mock };

  const owner: CurrentUserPayload = { id: 'owner-1', email: 'owner@gmail.com', role: 'owner' };

  beforeEach(async () => {
    prisma = {
      user: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
      adminInvite: { create: jest.fn(), deleteMany: jest.fn() },
      authSession: { updateMany: jest.fn() },
      order: { findMany: jest.fn(), findUnique: jest.fn(), count: jest.fn(), updateMany: jest.fn() },
      produk: { findMany: jest.fn(), findFirst: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
      produkVarian: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
        count: jest.fn(),
      },
      promoCode: { updateMany: jest.fn() },
      $transaction: jest.fn(async (arg: unknown) => {
        if (typeof arg === 'function') return (arg as (tx: unknown) => unknown)(prisma);
        return Promise.all(arg as Promise<unknown>[]);
      }),
    };
    auditService = { log: jest.fn().mockResolvedValue(undefined) };
    mailService = { sendAdminInviteEmail: jest.fn().mockResolvedValue(undefined) };
    storageService = { deleteProductImagesIfUnused: jest.fn().mockResolvedValue(undefined) };
    eventsService = { emitOrderUpdate: jest.fn(), disconnectUser: jest.fn() };
    paymentService = { cancelMidtransTransaction: jest.fn().mockResolvedValue(true) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
        { provide: MailService, useValue: mailService },
        { provide: StorageService, useValue: storageService },
        { provide: EventsService, useValue: eventsService },
        { provide: PaymentService, useValue: paymentService },
      ],
    }).compile();

    service = module.get<AdminService>(AdminService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('Admin users management', () => {
    it('promotes an existing regular user to admin', async () => {
      prisma.user.findUnique.mockResolvedValue({ id_user: 'u2', email: 'u2@gmail.com', role: 'user', email_verified_at: new Date() });
      prisma.user.update.mockResolvedValue({ id_user: 'u2', email: 'u2@gmail.com', nama_user: 'U2', role: 'admin' });

      const res = await service.inviteAdmin('u2@gmail.com', 'U2', null, null, 'http://localhost:3000', owner);

      expect(res.promoted).toBe(true);
      expect(res.created).toBe(false);
      expect(auditService.log).toHaveBeenCalled();
    });

    it('rejects inviting an existing active admin/owner, resends for unverified admin, and creates invite token for new admin', async () => {
      prisma.user.findUnique.mockResolvedValueOnce({
        id_user: 'a1',
        email: 'a@gmail.com',
        role: 'admin',
        email_verified_at: new Date(),
        password_hash: 'hashed-pw',
      });
      await expect(
        service.inviteAdmin('a@gmail.com', 'A', null, null, 'http://localhost:3000', owner),
      ).rejects.toThrow(ConflictException);

      // Unverified pending admin with no password can be re-invited
      prisma.user.findUnique.mockResolvedValueOnce({
        id_user: 'a-pending',
        email: 'pending@gmail.com',
        nama_user: 'Pending Admin',
        role: 'admin',
        email_verified_at: null,
        password_hash: null,
      });
      prisma.adminInvite.deleteMany.mockResolvedValueOnce({ count: 1 });
      prisma.adminInvite.create.mockResolvedValueOnce({ id: 'inv-resend' });
      const resent = await service.inviteAdmin(
        'pending@gmail.com',
        'Pending Admin',
        null,
        null,
        'http://localhost:3000',
        owner,
      );
      expect(resent.resent).toBe(true);
      expect(resent.inviteUrl).toContain('http://localhost:3000/invite?token=');
      expect(prisma.adminInvite.deleteMany).toHaveBeenCalledWith({
        where: { user_id: 'a-pending', accepted_at: null },
      });

      prisma.user.findUnique.mockResolvedValueOnce(null);
      prisma.user.create.mockResolvedValue({
        id_user: 'new-admin',
        email: 'new@gmail.com',
        nama_user: 'New Admin',
        role: 'admin',
      });
      prisma.adminInvite.create.mockResolvedValue({ id: 'inv-1' });

      const res = await service.inviteAdmin(
        'new@gmail.com',
        'New Admin',
        null,
        null,
        'http://localhost:3000',
        owner,
      );
      expect(res.created).toBe(true);
      expect(res.inviteUrl).toContain('http://localhost:3000/invite?token=');
      expect(mailService.sendAdminInviteEmail).toHaveBeenCalled();
    });

    it('updates admin name and demotes admin revoking sessions & incrementing token_version', async () => {
      prisma.user.findUnique.mockResolvedValue({ id_user: 'a2', email: 'a2@gmail.com', nama_user: 'Old', role: 'admin' });
      prisma.user.update.mockResolvedValue({ id_user: 'a2', email: 'a2@gmail.com', nama_user: 'New', role: 'admin' });

      const updated = await service.updateAdminName('a2', 'New', owner);
      expect(updated.success).toBe(true);

      await expect(service.changeUserRole(owner.id, 'user', owner)).rejects.toThrow(ForbiddenException);

      prisma.authSession.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.update.mockResolvedValue({ id_user: 'a2', email: 'a2@gmail.com', nama_user: 'New', role: 'user' });
      const demoted = await service.changeUserRole('a2', 'user', owner);
      expect(demoted.data.role).toBe('user');
    });
  });

  describe('Admin orders management', () => {
    it('paginates and filters admin orders', async () => {
      prisma.order.findMany.mockResolvedValue([
        {
          id: 'o1',
          subtotal: 100000,
          discount: 0,
          shipping_cost: 9000,
          grand_total: 109000,
          order_items: [{ id: 'oi1', price: 100000 }],
        },
      ]);
      prisma.order.count.mockResolvedValue(1);

      const res = await service.getAllOrders(1, 10, 'paid', 'INV');
      expect(res.success).toBe(true);
      expect(res.data).toHaveLength(1);
      expect(res.pagination.total).toBe(1);
    });

    it('enforces valid status transitions and restores stock/promo on cancellation', async () => {
      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'o1',
        user_id: 'u1',
        invoice_number: 'INV-1',
        status: 'delivered',
        order_items: [],
      });
      await expect(service.updateOrderStatus('o1', 'cancelled', owner)).rejects.toThrow(
        BadRequestException,
      );

      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'o2',
        user_id: 'u1',
        invoice_number: 'INV-2',
        status: 'pending',
        promo_code: 'LEBARAN26',
        order_items: [{ variant_id: 'v1', qty: 2 }],
      });
      prisma.order.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.produkVarian.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.promoCode.updateMany.mockResolvedValueOnce({ count: 1 });

      const res = await service.updateOrderStatus('o2', 'cancelled', owner);
      expect(res.status).toBe('cancelled');
      expect(paymentService.cancelMidtransTransaction).toHaveBeenCalledWith('o2');
      expect(eventsService.emitOrderUpdate).toHaveBeenCalledWith('o2', 'u1', 'cancelled');
    });

    it('restores stock and promo usage on shipped -> returned transition', async () => {
      prisma.order.findUnique.mockResolvedValueOnce({
        id: 'o3',
        user_id: 'u1',
        invoice_number: 'INV-3',
        status: 'shipped',
        promo_code: 'LEBARAN26',
        order_items: [{ variant_id: 'v1', qty: 4 }],
      });
      prisma.order.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.produkVarian.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.promoCode.updateMany.mockResolvedValueOnce({ count: 1 });

      const res = await service.updateOrderStatus('o3', 'returned', owner);
      expect(res.status).toBe('returned');
      expect(prisma.produkVarian.updateMany).toHaveBeenCalledWith({
        where: { id: 'v1' },
        data: { stok: { increment: 4 } },
      });
      expect(prisma.promoCode.updateMany).toHaveBeenCalled();
    });
  });

  describe('Admin products CRUD', () => {
    it('creates, updates, and deletes product variants while cleaning up unused local images', async () => {
      prisma.produk.findMany.mockResolvedValue([]);
      prisma.produk.findUnique.mockResolvedValue(null);
      prisma.produk.create.mockResolvedValue({ id: 'prod-1', nama_produk: 'Nastar', slug: 'nastar' });
      prisma.produkVarian.create.mockResolvedValue({
        id: 'v-1',
        produk_id: 'prod-1',
        ukuran: '500gr',
        price: 85000,
        stok: 50,
        tinggi: 7,
        diameter: 9,
        img: '/uploads/foto-produk/main.png',
        foto_2: '/uploads/foto-produk/detail.png',
        foto_3: null,
        produk: { id: 'prod-1', nama_produk: 'Nastar', deskripsi: 'Enak', slug: 'nastar' },
      });

      const created = await service.createProduct(
        {
          nama_produk: 'Nastar',
          deskripsi: 'Enak',
          ukuran: '500gr',
          price: 85000,
          stok: 50,
          berat: 550,
          tinggi: 7,
          diameter: 9,
          img: '/uploads/foto-produk/main.png',
          foto_2: '/uploads/foto-produk/detail.png',
        },
        owner,
      );
      expect(created.success).toBe(true);

      prisma.produkVarian.findUnique.mockResolvedValue({
        id: 'v-1',
        produk_id: 'prod-1',
        ukuran: '500gr',
        img: '/uploads/foto-produk/main.png',
        foto_2: '/uploads/foto-produk/detail.png',
        foto_3: null,
        produk: { id: 'prod-1', nama_produk: 'Nastar' },
      });
      prisma.produkVarian.update.mockResolvedValue({
        id: 'v-1',
        produk_id: 'prod-1',
        ukuran: '500gr',
        price: 90000,
        tinggi: 7,
        diameter: 9,
        img: '/uploads/foto-produk/main-v2.png',
        produk: { id: 'prod-1', nama_produk: 'Nastar', deskripsi: 'Enak', slug: 'nastar' },
      });

      const updated = await service.updateProduct(
        'v-1',
        { price: 90000, img: '/uploads/foto-produk/main-v2.png' },
        owner,
      );
      expect(updated.success).toBe(true);
      expect(storageService.deleteProductImagesIfUnused).toHaveBeenCalledWith([
        '/uploads/foto-produk/main.png',
      ]);

      prisma.produkVarian.delete.mockResolvedValue({});
      prisma.produkVarian.count.mockResolvedValue(0);
      prisma.produk.delete.mockResolvedValue({});

      const deleted = await service.deleteProduct('v-1', owner);
      expect(deleted.success).toBe(true);
      expect(prisma.produk.delete).toHaveBeenCalledWith({ where: { id: 'prod-1' } });

      prisma.produkVarian.findUnique.mockResolvedValueOnce(null);
      await expect(service.deleteProduct('missing', owner)).rejects.toThrow(NotFoundException);
    });

    it('rejects duplicate (produk_id, ukuran) case-insensitively on createProduct', async () => {
      prisma.produk.findMany.mockResolvedValueOnce([
        {
          id: 'prod-1',
          nama_produk: 'Nastar',
          produk_varian: [{ id: 'v-1', ukuran: '500gr', img: '/uploads/foto-produk/main.png' }],
        },
      ]);

      await expect(
        service.createProduct(
          {
            nama_produk: 'Nastar',
            ukuran: ' 500GR ',
            price: 85000,
            stok: 10,
            berat: 550,
            tinggi: 7,
            diameter: 9,
          },
          owner,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('validates product DTOs: rejects null on non-nullable fields and enforces numeric max bounds', () => {
      const nullUpdate = plainToInstance(UpdateProductDto, {
        nama_produk: null,
        ukuran: null,
        price: null,
        stok: null,
        berat: null,
        tinggi: null,
        diameter: null,
      });
      const nullErrors = validateSync(nullUpdate);
      expect(nullErrors.map((e) => e.property).sort()).toEqual([
        'berat',
        'diameter',
        'nama_produk',
        'price',
        'stok',
        'tinggi',
        'ukuran',
      ]);

      // Nullable-friendly fields remain allowed
      const nullableUpdate = plainToInstance(UpdateProductDto, {
        deskripsi: null,
        img: null,
        foto_2: null,
        foto_3: '',
      });
      expect(validateSync(nullableUpdate)).toHaveLength(0);

      const overflowCreate = plainToInstance(CreateProductDto, {
        nama_produk: 'Nastar',
        ukuran: '500gr',
        price: 1_000_000_000,
        stok: 2_000_000,
        berat: 2_000_000,
        tinggi: 10000,
        diameter: 10000,
      });
      expect(validateSync(overflowCreate).map((e) => e.property).sort()).toEqual([
        'berat',
        'diameter',
        'price',
        'stok',
        'tinggi',
      ]);
    });
  });
});
