import * as crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { EventsService } from '../../common/events/events.service';
import { MailService } from '../../common/mail/mail.service';
import { StorageService } from '../../common/storage/storage.service';
import { restorePromoUsage } from '../../common/utils/promo.util';
import { ADMIN_TERMINAL_STATUSES, CurrentUserPayload } from '../../types';
import { AuditService } from '../audit/audit.service';
import { PaymentService } from '../payment/payment.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

const VALID_TRANSITIONS: Record<string, string[]> = {
  draft: ['cancelled'],
  pending: ['paid', 'cancelled'],
  paid: ['shipped', 'delivered', 'cancelled', 'refunded'],
  shipped: ['delivered', 'returned'],
  cancel_requested: ['cancelled', 'paid', 'refunded'],
};

const INVITE_TTL_MS = 48 * 60 * 60 * 1000;

function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly mailService: MailService,
    private readonly storageService: StorageService,
    private readonly eventsService: EventsService,
    @Optional()
    @Inject(forwardRef(() => PaymentService))
    private readonly paymentService?: PaymentService,
  ) {}

  // ==================== ADMIN USERS ====================

  async getAdminUsers() {
    try {
      const data = await this.prisma.user.findMany({
        where: { role: { in: ['admin', 'owner'] } },
        select: {
          id_user: true,
          nama_user: true,
          email: true,
          role: true,
          no_hp: true,
          alamat: true,
          created_at: true,
        },
        orderBy: { created_at: 'desc' },
      });
      return { data };
    } catch (err) {
      this.logger.error('Failed to fetch admin users:', err);
      throw new InternalServerErrorException('Gagal memuat daftar admin');
    }
  }

  async inviteAdmin(
    email: string,
    name: string,
    noHp: string | null,
    alamat: string | null,
    primaryOrigin: string,
    actor: CurrentUserPayload,
  ) {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim() || cleanEmail.split('@')[0];
    const cleanHp = noHp?.trim() || null;
    const cleanAlamat = alamat?.trim() || null;

    const existing = await this.prisma.user.findUnique({ where: { email: cleanEmail } });

    if (existing) {
      const currentRole = existing.role.trim().toLowerCase();
      if (currentRole === 'owner') {
        throw new ConflictException('Email ini sudah terdaftar sebagai admin atau owner.');
      }
      if (currentRole === 'admin') {
        if (!existing.email_verified_at && !existing.password_hash) {
          const rawInviteToken = crypto.randomBytes(32).toString('hex');
          const inviteHash = crypto.createHash('sha256').update(rawInviteToken).digest('hex');

          await this.prisma.$transaction(async (tx) => {
            await tx.adminInvite.deleteMany({
              where: { user_id: existing.id_user, accepted_at: null },
            });
            await tx.adminInvite.create({
              data: {
                user_id: existing.id_user,
                email: cleanEmail,
                invited_by: actor.id,
                token_hash: inviteHash,
                expires_at: new Date(Date.now() + INVITE_TTL_MS),
              },
            });
          });

          const inviteUrl = `${primaryOrigin}/invite?token=${rawInviteToken}`;
          await this.mailService.sendAdminInviteEmail(cleanEmail, existing.nama_user, inviteUrl);

          await this.auditService.log({
            userId: actor.id,
            userEmail: actor.email,
            userRole: actor.role,
            action: 'create_admin',
            entityType: 'admin',
            entityId: existing.id_user,
            details: { email: cleanEmail, mode: 'resend_invite' },
          });

          return {
            success: true,
            created: true,
            resent: true,
            inviteUrl,
            message: `Undangan admin baru dikirim ulang ke ${cleanEmail} (cek Mailpit http://localhost:8025 atau salin link undangan).`,
            data: {
              id_user: existing.id_user,
              email: existing.email,
              nama_user: existing.nama_user,
              role: existing.role,
            },
          };
        }

        throw new ConflictException('Email ini sudah terdaftar sebagai admin atau owner.');
      }

      if (!existing.email_verified_at) {
        // Akun yang belum terverifikasi tidak bisa langsung login sebagai admin
        // (verify-otp & login menolak akun non-user / belum verifikasi). Jadi kirim
        // undangan admin seperti akun baru: lewat link undangan ia setel password
        // dan email otomatis terverifikasi.
        const rawInviteToken = crypto.randomBytes(32).toString('hex');
        const inviteHash = crypto.createHash('sha256').update(rawInviteToken).digest('hex');

        const promotedUnverified = await this.prisma.$transaction(async (tx) => {
          const user = await tx.user.update({
            where: { id_user: existing.id_user },
            data: { role: 'admin', is_active: true },
            select: { id_user: true, email: true, nama_user: true, role: true },
          });
          await tx.adminInvite.deleteMany({
            where: { user_id: user.id_user, accepted_at: null },
          });
          await tx.adminInvite.create({
            data: {
              user_id: user.id_user,
              email: cleanEmail,
              invited_by: actor.id,
              token_hash: inviteHash,
              expires_at: new Date(Date.now() + INVITE_TTL_MS),
            },
          });
          return user;
        });

        const inviteUrl = `${primaryOrigin}/invite?token=${rawInviteToken}`;
        await this.mailService.sendAdminInviteEmail(cleanEmail, promotedUnverified.nama_user, inviteUrl);

        await this.auditService.log({
          userId: actor.id,
          userEmail: actor.email,
          userRole: actor.role,
          action: 'create_admin',
          entityType: 'admin',
          entityId: promotedUnverified.id_user,
          details: { email: cleanEmail, mode: 'promote_unverified_invite' },
        });

        return {
          success: true,
          created: false,
          promoted: true,
          inviteUrl,
          message: `Akun ${cleanEmail} dipromosikan menjadi Admin. Undangan aktivasi dikirim (cek Mailpit http://localhost:8025 atau salin link undangan).`,
          data: promotedUnverified,
        };
      }

      const promoted = await this.prisma.user.update({
        where: { id_user: existing.id_user },
        data: { role: 'admin' },
        select: { id_user: true, email: true, nama_user: true, role: true },
      });

      await this.auditService.log({
        userId: actor.id,
        userEmail: actor.email,
        userRole: actor.role,
        action: 'create_admin',
        entityType: 'admin',
        entityId: promoted.id_user,
        details: { email: cleanEmail, mode: 'promote_existing' },
      });

      return {
        success: true,
        created: false,
        promoted: true,
        message: `Akun ${cleanEmail} berhasil dipromosikan menjadi Admin.`,
        data: promoted,
      };
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const createdUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: cleanEmail,
          nama_user: cleanName,
          role: 'admin',
          no_hp: cleanHp,
          alamat: cleanAlamat,
          password_hash: null,
          email_verified_at: null,
          is_active: true,
        },
      });

      await tx.adminInvite.create({
        data: {
          user_id: user.id_user,
          email: cleanEmail,
          invited_by: actor.id,
          token_hash: tokenHash,
          expires_at: new Date(Date.now() + INVITE_TTL_MS),
        },
      });

      return user;
    });

    const inviteUrl = `${primaryOrigin}/invite?token=${rawToken}`;
    await this.mailService.sendAdminInviteEmail(cleanEmail, cleanName, inviteUrl);

    await this.auditService.log({
      userId: actor.id,
      userEmail: actor.email,
      userRole: actor.role,
      action: 'create_admin',
      entityType: 'admin',
      entityId: createdUser.id_user,
      details: { email: cleanEmail, mode: 'invite_new' },
    });

    return {
      success: true,
      created: true,
      inviteUrl,
      message: `Undangan admin dikirim ke ${cleanEmail} (cek Mailpit http://localhost:8025 atau salin link undangan).`,
      data: {
        id_user: createdUser.id_user,
        email: createdUser.email,
        nama_user: createdUser.nama_user,
        role: createdUser.role,
      },
    };
  }

  async updateAdminName(userId: string, namaUser: string, actor: CurrentUserPayload) {
    const trimmed = namaUser.trim();
    if (!trimmed) {
      throw new BadRequestException('Nama tidak boleh kosong');
    }

    const target = await this.prisma.user.findUnique({ where: { id_user: userId } });
    if (!target || !['admin', 'owner'].includes(target.role.trim().toLowerCase())) {
      throw new NotFoundException('Admin tidak ditemukan');
    }

    const updated = await this.prisma.user.update({
      where: { id_user: userId },
      data: { nama_user: trimmed },
      select: { id_user: true, nama_user: true, email: true, role: true },
    });

    await this.auditService.log({
      userId: actor.id,
      userEmail: actor.email,
      userRole: actor.role,
      action: 'update_admin_name',
      entityType: 'admin',
      entityId: userId,
      details: { old_name: target.nama_user, new_name: trimmed },
    });

    return { success: true, data: updated };
  }

  async changeUserRole(userId: string, newRole: string, actor: CurrentUserPayload) {
    if (userId === actor.id) {
      throw new ForbiddenException('Tidak dapat mengubah role akun Anda sendiri.');
    }

    const normalizedNewRole = newRole.trim().toLowerCase();
    if (normalizedNewRole !== 'admin' && normalizedNewRole !== 'user') {
      throw new BadRequestException('Role hanya boleh admin atau user.');
    }

    const target = await this.prisma.user.findUnique({ where: { id_user: userId } });
    if (!target) {
      throw new NotFoundException('Pengguna tidak ditemukan');
    }

    const currentRole = target.role.trim().toLowerCase();
    if (currentRole === 'owner') {
      throw new ForbiddenException('Tidak dapat mengubah role Owner.');
    }
    if (currentRole === normalizedNewRole) {
      return { success: true, message: 'Role tidak berubah', data: { id_user: target.id_user, role: currentRole } };
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.authSession.updateMany({
        where: { user_id: userId, revoked_at: null },
        data: { revoked_at: new Date() },
      });
      await tx.adminInvite.deleteMany({
        where: { user_id: userId, accepted_at: null },
      });
      return tx.user.update({
        where: { id_user: userId },
        data: {
          role: normalizedNewRole,
          token_version: { increment: 1 },
        },
        select: { id_user: true, email: true, nama_user: true, role: true },
      });
    });

    // Tutup juga stream SSE yang sudah terbuka milik user yang diubah role-nya.
    this.eventsService.disconnectUser(userId);

    await this.auditService.log({
      userId: actor.id,
      userEmail: actor.email,
      userRole: actor.role,
      action: normalizedNewRole === 'user' ? 'delete_admin' : 'create_admin',
      entityType: 'admin',
      entityId: userId,
      details: { email: target.email, from: currentRole, to: normalizedNewRole },
    });

    return { success: true, data: updated };
  }

  // ==================== ADMIN ORDERS ====================

  async getAllOrders(page = 1, limit = 20, status?: string, search?: string) {
    const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
    const safeLimit = Number.isFinite(limit) && limit >= 1 ? Math.min(Math.floor(limit), 100) : 20;
    const skip = (safePage - 1) * safeLimit;

    const where: Prisma.OrderWhereInput = {};
    if (status && status !== 'all' && status !== 'semua') {
      where.status = status.trim().toLowerCase();
    }
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { customer_name: { contains: q } },
        { invoice_number: { contains: q } },
        { customer_phone: { contains: q } },
      ];
    }

    try {
      const [rows, total] = await this.prisma.$transaction([
        this.prisma.order.findMany({
          where,
          include: {
            order_items: {
              include: {
                produk_varian: { select: { img: true } },
              },
            },
          },
          orderBy: { created_at: 'desc' },
          skip,
          take: safeLimit,
        }),
        this.prisma.order.count({ where }),
      ]);

      const data = rows.map((o) => ({
        ...o,
        subtotal: Number(o.subtotal),
        discount: Number(o.discount ?? 0),
        shipping_cost: Number(o.shipping_cost ?? 0),
        grand_total: Number(o.grand_total),
        order_items: o.order_items.map((it) => ({
          ...it,
          price: Number(it.price),
        })),
      }));

      return {
        success: true,
        data,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          totalPages: Math.ceil(total / safeLimit) || 1,
        },
      };
    } catch (err) {
      this.logger.error('Failed to fetch admin orders:', err);
      throw new InternalServerErrorException('Gagal memuat daftar pesanan');
    }
  }

  async updateOrderStatus(orderId: string, rawStatus: string, actor: CurrentUserPayload) {
    const status = rawStatus.trim().toLowerCase();
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { order_items: true },
    });

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    const currentStatus = (order.status || 'draft').trim().toLowerCase();
    if (currentStatus === status) {
      return { success: true, message: 'Status pesanan sudah sama', status };
    }

    if ((ADMIN_TERMINAL_STATUSES as readonly string[]).includes(currentStatus)) {
      throw new BadRequestException(`Pesanan dengan status ${currentStatus} tidak dapat diubah lagi.`);
    }

    const allowedNext = VALID_TRANSITIONS[currentStatus] || [];
    if (!allowedNext.includes(status)) {
      throw new BadRequestException(`Transisi status dari ${currentStatus} ke ${status} tidak diizinkan.`);
    }

    if (currentStatus === 'pending' && status === 'cancelled' && this.paymentService) {
      const closed = await this.paymentService.cancelMidtransTransaction(orderId);
      if (!closed) {
        throw new ConflictException(
          'Pembayaran pesanan ini sedang diproses atau sudah berhasil di Midtrans. Muat ulang status pesanan terlebih dahulu.',
        );
      }
    }

    const shouldRestoreStockAndPromo =
      (['cancelled', 'refunded'].includes(status) &&
        ['draft', 'pending', 'paid', 'cancel_requested'].includes(currentStatus)) ||
      (status === 'returned' && currentStatus === 'shipped');

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.updateMany({
        where: { id: orderId, status: currentStatus },
        data: { status },
      });
      if (updated.count === 0) {
        throw new ConflictException('Status pesanan berubah secara bersamaan, silakan muat ulang.');
      }

      if (shouldRestoreStockAndPromo) {
        for (const item of order.order_items) {
          if (!item.variant_id) continue;
          await tx.produkVarian.updateMany({
            where: { id: item.variant_id },
            data: { stok: { increment: item.qty } },
          });
        }

        if (order.promo_code) {
          await restorePromoUsage(tx, order.promo_code, this.logger);
        }
      }
    });

    this.eventsService.emitOrderUpdate(orderId, order.user_id, status);

    await this.auditService.log({
      userId: actor.id,
      userEmail: actor.email,
      userRole: actor.role,
      action: 'update_order_status',
      entityType: 'order',
      entityId: orderId,
      details: {
        invoice_number: order.invoice_number,
        from: currentStatus,
        to: status,
      },
    });

    return {
      success: true,
      message: `Status pesanan berhasil diperbarui menjadi ${status}`,
      status,
    };
  }

  // ==================== ADMIN PRODUCTS ====================

  async getAllProducts() {
    try {
      const variants = await this.prisma.produkVarian.findMany({
        include: {
          produk: {
            select: { id: true, nama_produk: true, deskripsi: true, slug: true },
          },
        },
        orderBy: { created_at: 'desc' },
      });

      const data = variants.map((v) => ({
        ...v,
        price: Number(v.price),
        tinggi: v.tinggi != null ? Number(v.tinggi) : 7,
        diameter: v.diameter != null ? Number(v.diameter) : 9,
      }));

      return { success: true, data };
    } catch (err) {
      this.logger.error('Failed to fetch admin products:', err);
      throw new InternalServerErrorException('Gagal memuat daftar produk');
    }
  }

  async createProduct(dto: CreateProductDto, actor: CurrentUserPayload) {
    const namaProduk = dto.nama_produk.trim();
    const ukuran = dto.ukuran.trim();

    const candidateParents = await this.prisma.produk.findMany({
      where: { nama_produk: { contains: namaProduk } },
      include: { produk_varian: true },
    });
    const existingParent =
      candidateParents.find(
        (p) => p.nama_produk.trim().toLowerCase() === namaProduk.toLowerCase(),
      ) ?? null;

    let img = dto.img?.trim() || null;
    let foto2 = dto.foto_2?.trim() || null;
    let foto3 = dto.foto_3?.trim() || null;

    if (existingParent) {
      const duplicateVariant = existingParent.produk_varian.find(
        (v) => v.ukuran.trim().toLowerCase() === ukuran.toLowerCase(),
      );
      if (duplicateVariant) {
        throw new ConflictException(
          `Varian ukuran '${ukuran}' sudah ada untuk produk '${existingParent.nama_produk}'.`,
        );
      }

      const sibling = existingParent.produk_varian.find((v) => v.img);
      if (!img && sibling?.img) img = sibling.img;
      if (!foto2 && sibling?.foto_2) foto2 = sibling.foto_2;
      if (!foto3 && sibling?.foto_3) foto3 = sibling.foto_3;
      if (!img) {
        throw new BadRequestException('Gambar utama produk wajib diunggah.');
      }
    } else {
      if (!img || !foto2) {
        throw new BadRequestException('Produk baru wajib memiliki foto utama (img) dan foto detail (foto_2).');
      }
    }

    const created = await this.prisma.$transaction(async (tx) => {
      let parentId = existingParent?.id;

      if (!parentId) {
        const baseSlug = generateSlug(namaProduk) || `produk-${Date.now()}`;
        let slug = baseSlug;
        for (let attempt = 0; attempt < 5; attempt++) {
          const dup = await tx.produk.findUnique({ where: { slug }, select: { id: true } });
          if (!dup) break;
          slug = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;
        }

        const newParent = await tx.produk.create({
          data: {
            nama_produk: namaProduk,
            deskripsi: dto.deskripsi?.trim() || null,
            slug,
          },
        });
        parentId = newParent.id;
      }

      return tx.produkVarian.create({
        data: {
          produk_id: parentId,
          ukuran,
          price: dto.price,
          stok: dto.stok,
          berat: dto.berat,
          tinggi: dto.tinggi,
          diameter: dto.diameter,
          img,
          foto_2: foto2,
          foto_3: foto3,
        },
        include: {
          produk: { select: { id: true, nama_produk: true, deskripsi: true, slug: true } },
        },
      });
    });

    await this.auditService.log({
      userId: actor.id,
      userEmail: actor.email,
      userRole: actor.role,
      action: 'create_product',
      entityType: 'product',
      entityId: created.id,
      details: { nama_produk: namaProduk, ukuran, price: dto.price, stok: dto.stok },
    });

    return {
      success: true,
      data: {
        ...created,
        price: Number(created.price),
        tinggi: created.tinggi != null ? Number(created.tinggi) : 7,
        diameter: created.diameter != null ? Number(created.diameter) : 9,
      },
    };
  }

  async updateProduct(variantId: string, dto: UpdateProductDto, actor: CurrentUserPayload) {
    const existing = await this.prisma.produkVarian.findUnique({
      where: { id: variantId },
      include: { produk: true },
    });

    if (!existing) {
      throw new NotFoundException('Produk tidak ditemukan');
    }

    const parentUpdate: Prisma.ProdukUpdateInput = {};
    if (dto.nama_produk !== undefined && dto.nama_produk !== null) parentUpdate.nama_produk = dto.nama_produk.trim();
    if (dto.deskripsi !== undefined) parentUpdate.deskripsi = dto.deskripsi?.trim() || null;

    const variantUpdate: Prisma.ProdukVarianUpdateInput = {};
    if (dto.ukuran !== undefined && dto.ukuran !== null) variantUpdate.ukuran = dto.ukuran.trim();
    if (dto.price !== undefined && dto.price !== null) variantUpdate.price = dto.price;
    if (dto.stok !== undefined && dto.stok !== null) variantUpdate.stok = dto.stok;
    if (dto.berat !== undefined && dto.berat !== null) variantUpdate.berat = dto.berat;
    if (dto.tinggi !== undefined && dto.tinggi !== null) variantUpdate.tinggi = dto.tinggi;
    if (dto.diameter !== undefined && dto.diameter !== null) variantUpdate.diameter = dto.diameter;

    const oldImages: string[] = [];
    if (dto.img !== undefined && dto.img !== null && dto.img.trim() !== '') {
      const nextImg = dto.img.trim();
      if (existing.img && existing.img !== nextImg) oldImages.push(existing.img);
      variantUpdate.img = nextImg;
    }
    if (dto.foto_2 !== undefined) {
      const nextF2 = dto.foto_2 ? dto.foto_2.trim() || null : null;
      if (existing.foto_2 && existing.foto_2 !== nextF2) oldImages.push(existing.foto_2);
      variantUpdate.foto_2 = nextF2;
    }
    if (dto.foto_3 !== undefined) {
      const nextF3 = dto.foto_3 ? dto.foto_3.trim() || null : null;
      if (existing.foto_3 && existing.foto_3 !== nextF3) oldImages.push(existing.foto_3);
      variantUpdate.foto_3 = nextF3;
    }

    if (Object.keys(parentUpdate).length === 0 && Object.keys(variantUpdate).length === 0) {
      throw new BadRequestException('Tidak ada data produk yang diubah');
    }

    // Cegah duplikat: nama produk yang sama dengan produk lain, atau ukuran varian
    // yang sama dengan varian saudara (createProduct sudah menolak, update belum).
    if (parentUpdate.nama_produk !== undefined) {
      const nextName = String(parentUpdate.nama_produk).trim().toLowerCase();
      const others = await this.prisma.produk.findMany({
        where: { id: { not: existing.produk_id } },
        select: { nama_produk: true },
      });
      if (others.some((o) => o.nama_produk.trim().toLowerCase() === nextName)) {
        throw new ConflictException('Nama produk sudah digunakan produk lain');
      }
    }
    if (variantUpdate.ukuran !== undefined) {
      const nextSize = String(variantUpdate.ukuran).trim().toLowerCase();
      const siblings = await this.prisma.produkVarian.findMany({
        where: { produk_id: existing.produk_id, id: { not: variantId } },
        select: { ukuran: true },
      });
      if (siblings.some((s) => s.ukuran.trim().toLowerCase() === nextSize)) {
        throw new ConflictException('Ukuran tersebut sudah ada pada varian produk ini');
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (Object.keys(parentUpdate).length > 0) {
        await tx.produk.update({
          where: { id: existing.produk_id },
          data: parentUpdate,
        });
      }
      return tx.produkVarian.update({
        where: { id: variantId },
        data: variantUpdate,
        include: {
          produk: { select: { id: true, nama_produk: true, deskripsi: true, slug: true } },
        },
      });
    });

    if (oldImages.length > 0) {
      await this.storageService.deleteProductImagesIfUnused(oldImages);
    }

    await this.auditService.log({
      userId: actor.id,
      userEmail: actor.email,
      userRole: actor.role,
      action: 'update_product',
      entityType: 'product',
      entityId: variantId,
      details: { nama_produk: updated.produk.nama_produk, ukuran: updated.ukuran },
    });

    return {
      success: true,
      data: {
        ...updated,
        price: Number(updated.price),
        tinggi: updated.tinggi != null ? Number(updated.tinggi) : 7,
        diameter: updated.diameter != null ? Number(updated.diameter) : 9,
      },
      oldImages,
    };
  }

  async deleteProduct(variantId: string, actor: CurrentUserPayload) {
    const existing = await this.prisma.produkVarian.findUnique({
      where: { id: variantId },
      include: { produk: { select: { id: true, nama_produk: true } } },
    });

    if (!existing) {
      throw new NotFoundException('Produk tidak ditemukan');
    }

    const deletedImages = [existing.img, existing.foto_2, existing.foto_3].filter(
      (u): u is string => Boolean(u),
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.produkVarian.delete({ where: { id: variantId } });
      const remaining = await tx.produkVarian.count({
        where: { produk_id: existing.produk_id },
      });
      if (remaining === 0) {
        await tx.produk.delete({ where: { id: existing.produk_id } });
      }
    });

    await this.storageService.deleteProductImagesIfUnused(deletedImages);

    await this.auditService.log({
      userId: actor.id,
      userEmail: actor.email,
      userRole: actor.role,
      action: 'delete_product',
      entityType: 'product',
      entityId: variantId,
      details: { nama_produk: existing.produk.nama_produk, ukuran: existing.ukuran },
    });

    return { success: true, deletedImages };
  }
}
