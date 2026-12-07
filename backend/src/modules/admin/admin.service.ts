import * as crypto from 'crypto';

import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, Logger, NotFoundException, Optional } from '@nestjs/common';

import { SupabaseService } from '../../config/supabase.config';
import { ADMIN_TERMINAL_STATUSES, CurrentUserPayload } from '../../types';
import { restorePromoUsage } from '../../common/utils/promo.util';
import { AuditService } from '../audit/audit.service';
import { PaymentService } from '../payment/payment.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

const ADMIN_FIELDS = 'id_user, nama_user, no_hp, alamat, created_at, role, email';
const VARIANT_SELECT_FIELDS = 'id, produk_id, ukuran, price, stok, berat, tinggi, diameter, img, foto_2, foto_3, produk(nama_produk, deskripsi)';

function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function sanitizePostgrestSearch(raw: string): string {
  return raw
    .trim()
    .slice(0, 100)
    .replace(/[,()"*.\\;]/g, ' ')
    .replace(/[%_]/g, '\\$&')
    .replace(/\s+/g, ' ')
    .trim();
}

function isAlreadyRegisteredAuthError(err: { status?: number; code?: string; message?: string }): boolean {
  if (err.status === 422) return true;
  if (err.code === 'email_exists' || err.code === 'user_already_exists') return true;
  return /already\s+(been\s+)?registered|already\s+exists/i.test(err.message || '');
}

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private supabaseService: SupabaseService,
    private auditService: AuditService,
    @Optional() private paymentService?: PaymentService,
  ) {}

  async getAdminUsers() {
    const { data, error } = await this.supabaseService.adminClient
      .from('users')
      .select(ADMIN_FIELDS)
      .in('role', ['admin', 'owner'])
      .order('created_at', { ascending: false });
    if (error) {
      this.logger.error('Failed to fetch admin users:', error.message);
      throw new InternalServerErrorException('Gagal memuat daftar admin');
    }
    return { data: data ?? [] };
  }

  async inviteAdmin(
    email: string,
    namaUser: string,
    noHp: string | null,
    alamat: string | null,
    frontendUrl: string,
    caller?: CurrentUserPayload,
  ) {
    const supabaseAdmin = this.supabaseService.adminClient;
    const normalizedEmail = email.trim().toLowerCase();
    const escapedEmail = escapeIlike(normalizedEmail);
    const finalNama = namaUser.trim() || normalizedEmail.split('@')[0];
    const primaryOrigin = (frontendUrl || 'http://localhost:3000')
      .split(',')[0]
      .trim()
      .replace(/\/+$/, '');
    const inviteRedirectUrl = `${primaryOrigin}/invite`;

    const { data: existingProfile, error: profileError } = await supabaseAdmin
      .from('users')
      .select('id_user, email, role')
      .ilike('email', escapedEmail)
      .maybeSingle();
    if (profileError) {
      this.logger.error('Failed to check existing user profile:', profileError.message);
      throw new InternalServerErrorException('Gagal memeriksa profil pengguna');
    }

    if (existingProfile) {
      const existingRole = existingProfile.role?.toLowerCase();
      if (existingRole === 'admin' || existingRole === 'owner') {
        throw new ConflictException(`User dengan email tersebut sudah terdaftar dengan role ${existingProfile.role}.`);
      }
      // Only update role — keep existing user's name, phone, address
      const { data: userData, error: userError } = await supabaseAdmin
        .from('users')
        .update({ role: 'admin' })
        .eq('id_user', existingProfile.id_user)
        .select(ADMIN_FIELDS)
        .single();
      if (userError) {
        this.logger.error('Failed to promote user to admin:', userError.message);
        throw new InternalServerErrorException('Gagal meng-upgrade akun menjadi admin');
      }
      if (caller) {
        await this.auditService.log({
          user_id: caller.id, user_email: caller.email, user_role: caller.role,
          action: 'create_admin', entity_type: 'admin', entity_id: existingProfile.id_user,
          details: { email: normalizedEmail, promoted: true },
        });
      }
      return {
        success: true,
        message: `Akun "${userData.nama_user}" berhasil di-upgrade menjadi Admin.`,
        data: userData,
        promoted: true,
        redirectTo: null,
      };
    }

    const invitationMetadata = { nama_user: finalNama, role: 'admin', invitation_type: 'admin_invitation' };
    const { data: invited, error: inviteError } = await supabaseAdmin.auth.admin.inviteUserByEmail(normalizedEmail, {
      redirectTo: inviteRedirectUrl,
      data: invitationMetadata,
    });
    if (inviteError) {
      if (isAlreadyRegisteredAuthError(inviteError)) {
        throw new ConflictException('Email tersebut sudah terdaftar di sistem autentikasi.');
      }
      this.logger.error('Failed to send admin invitation:', inviteError.message);
      throw new InternalServerErrorException('Gagal mengirim undangan admin');
    }
    if (!invited?.user) {
      throw new InternalServerErrorException('Gagal mengirim undangan admin');
    }
    const authUserId = invited.user.id;

    const { data: userData, error: userError } = await supabaseAdmin
      .from('users')
      .upsert(
        { id_user: authUserId, nama_user: finalNama, no_hp: noHp, alamat, role: 'admin', email: normalizedEmail },
        { onConflict: 'id_user' },
      )
      .select(ADMIN_FIELDS)
      .single();
    if (userError) {
      if (userError.code === '23505') {
        throw new ConflictException('User dengan email tersebut sudah terdaftar.');
      }
      this.logger.error('Failed to upsert invited admin profile:', userError.message);
      throw new InternalServerErrorException('Gagal menyimpan profil admin');
    }

    if (caller) {
      await this.auditService.log({
        user_id: caller.id, user_email: caller.email, user_role: caller.role,
        action: 'create_admin', entity_type: 'admin', entity_id: authUserId,
        details: { email: normalizedEmail, invited: true },
      });
    }

    return {
      success: true,
      message: 'Invitation admin berhasil dibuat.',
      data: userData,
      redirectTo: inviteRedirectUrl,
    };
  }

  async updateAdminName(userId: string, name: string, caller?: CurrentUserPayload) {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new BadRequestException('Nama user wajib diisi.');
    }
    const { data, error } = await this.supabaseService.adminClient
      .from('users')
      .update({ nama_user: trimmedName })
      .eq('id_user', userId)
      .in('role', ['admin', 'owner'])
      .select(ADMIN_FIELDS)
      .maybeSingle();
    if (error) {
      this.logger.error('Failed to update admin name:', error.message);
      throw new InternalServerErrorException('Gagal memperbarui nama admin');
    }
    if (!data) {
      throw new NotFoundException('Admin tidak ditemukan');
    }
    if (caller) {
      await this.auditService.log({
        user_id: caller.id,
        user_email: caller.email,
        user_role: caller.role,
        action: 'update_admin_name',
        entity_type: 'admin',
        entity_id: userId,
        details: { nama_user: trimmedName },
      });
    }
    return { success: true, data };
  }

  async getAllOrders(page = 1, limit = 20, status?: string, search?: string) {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const offset = (safePage - 1) * safeLimit;

    let query = this.supabaseService.adminClient
      .from('orders')
      .select(`
        id, invoice_number, user_id, status, subtotal, discount,
        shipping_cost, grand_total, shipping_courier, shipping_address,
        customer_name, customer_phone, shipping_city, shipping_postal_code,
        payment_method, promo_code, tracking_number, biteship_order_id,
        created_at, customer_note,
        order_items (
          id,
          qty,
          price,
          product_name,
          ukuran,
          produk_varian (
            img
          )
        )
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + safeLimit - 1);

    if (status?.trim()) {
      query = query.eq('status', status.trim().toLowerCase());
    }

    if (search?.trim()) {
      const safeSearch = sanitizePostgrestSearch(search);
      if (safeSearch) {
        query = query.or(
          `customer_name.ilike.%${safeSearch}%,invoice_number.ilike.%${safeSearch}%,customer_phone.ilike.%${safeSearch}%`,
        );
      }
    }

    const { data, error, count } = await query;
    if (error) throw new InternalServerErrorException(error?.message || 'Database error');
    return {
      success: true,
      data: data ?? [],
      pagination: {
        page: safePage,
        limit: safeLimit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / safeLimit),
      },
    };
  }

  private static readonly VALID_STATUSES = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded', 'returned', 'cancel_requested'];
  private static readonly TERMINAL_STATUSES = ADMIN_TERMINAL_STATUSES as readonly string[];
  private static readonly VALID_TRANSITIONS: Record<string, string[]> = {
    draft: ['pending', 'cancelled'],
    pending: ['paid', 'cancelled'],
    paid: ['shipped', 'cancelled', 'refunded', 'cancel_requested'],
    cancel_requested: ['paid', 'cancelled', 'refunded'],
    shipped: ['delivered', 'returned'],
  };

  /**
   * Update an order's status with transition validation, stock restoration on cancel/refund, and promo rollback.
   * @param orderId - Order UUID to update
   * @param newStatus - Target status (must be a valid transition from current status)
   * @returns Object with success flag and updated order data
   */
  async updateOrderStatus(orderId: string, newStatus: string, caller?: CurrentUserPayload) {
    const status = newStatus.toLowerCase();
    if (!AdminService.VALID_STATUSES.includes(status)) {
      throw new ConflictException(`Status "${newStatus}" tidak valid. Status yang diizinkan: ${AdminService.VALID_STATUSES.join(', ')}`);
    }

    const supabase = this.supabaseService.adminClient;

    // Ambil order saat ini untuk validasi transisi
    const { data: currentOrder, error: fetchError } = await supabase
      .from('orders')
      .select('id, status, promo_code, discount')
      .eq('id', orderId)
      .maybeSingle();
    if (fetchError) {
      this.logger.error(`Failed to fetch order ${orderId}:`, fetchError.message);
      throw new InternalServerErrorException('Gagal memuat pesanan');
    }
    if (!currentOrder) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    const currentStatus = (currentOrder.status || '').toLowerCase();

    // Idempoten: jika status di DB sudah sama dengan target (mis. sudah di-update webhook), kembalikan sukses tanpa mutasi ulang
    if (currentStatus === status) {
      return { success: true, order: { id: currentOrder.id, status: currentStatus } };
    }

    // Tidak bisa mengubah order yang sudah terminal
    if (AdminService.TERMINAL_STATUSES.includes(currentStatus)) {
      throw new ConflictException(`Pesanan sudah berstatus "${currentStatus}" dan tidak dapat diubah.`);
    }

    // Validasi transisi status yang diizinkan (fail-closed untuk status tak dikenal)
    const allowedNext = AdminService.VALID_TRANSITIONS[currentStatus];
    if (!allowedNext || !allowedNext.includes(status)) {
      throw new ConflictException(
        allowedNext
          ? `Pesanan dengan status "${currentStatus}" tidak dapat diubah ke "${status}". Status yang diizinkan: ${allowedNext.join(', ')}`
          : `Pesanan dengan status "${currentStatus}" tidak dapat diubah ke "${status}".`,
      );
    }

    // 1. Update status FIRST (atomic lock)
    const { data, error } = await supabase
      .from('orders')
      .update({ status })
      .eq('id', orderId)
      .eq('status', currentStatus)
      .select('id, status')
      .maybeSingle();
    if (error) {
      this.logger.error(`Failed to update order status for ${orderId}:`, error.message);
      throw new InternalServerErrorException('Gagal mengubah status pesanan');
    }
    if (!data) {
      throw new ConflictException('Gagal mengubah status pesanan (status sudah berubah oleh operasi lain)');
    }

    const rollbackOrderStatus = async () => {
      const { error: rollbackErr } = await supabase
        .from('orders')
        .update({ status: currentStatus })
        .eq('id', orderId);
      if (rollbackErr) {
        this.logger.error(
          `CRITICAL: Failed to roll back order ${orderId} status to ${currentStatus}: ${rollbackErr.message}`,
        );
      }
    };

    // 2. THEN restore stock on cancel/refund
    if (['cancelled', 'refunded'].includes(status) && ['draft', 'pending', 'paid', 'cancel_requested'].includes(currentStatus)) {
      const restoreRpc = ['paid', 'cancel_requested'].includes(currentStatus) ? 'increment_stock' : 'restore_stock';
      const restoredItems: Array<{ variant_id: string; qty: number }> = [];

      const compensateRestoredStock = async () => {
        for (const restored of restoredItems) {
          try {
            const { error: compErr } = await supabase.rpc('reserve_stock', {
              p_variant_id: restored.variant_id,
              p_qty: restored.qty,
            });
            if (compErr) {
              this.logger.error(
                `Failed to compensate stock restore for variant ${restored.variant_id} (order ${orderId}): ${compErr.message}`,
              );
            }
          } catch (compEx) {
            this.logger.error(`Failed to compensate stock restore for variant ${restored.variant_id} (order ${orderId})`, compEx);
          }
        }
      };

      try {
        const { data: items, error: itemsError } = await supabase
          .from('order_items')
          .select('variant_id, qty')
          .eq('order_id', orderId);
        if (itemsError) {
          this.logger.error('Failed to fetch order items for stock restore, rolling back status:', itemsError);
          await rollbackOrderStatus();
          throw new InternalServerErrorException('Gagal memuat item pesanan untuk pengembalian stok, status dikembalikan');
        }
        if (items?.length) {
          for (const item of items) {
            if (!item.variant_id) continue;
            const { error: rpcError } = await supabase.rpc(restoreRpc, {
              p_variant_id: item.variant_id,
              p_qty: item.qty,
            });
            if (rpcError) {
              this.logger.error(
                `Failed to restore stock (${restoreRpc}) for variant ${item.variant_id} (order ${orderId}), rolling back:`,
                rpcError,
              );
              await compensateRestoredStock();
              await rollbackOrderStatus();
              throw new InternalServerErrorException('Gagal mengembalikan stok, status dikembalikan');
            }
            restoredItems.push({ variant_id: item.variant_id, qty: item.qty });
          }
          if (restoredItems.length > 0) {
            this.logger.log(`Stock restored (${restoreRpc}) for cancelled order ${orderId}`);
          }
        }
      } catch (err) {
        if (err instanceof InternalServerErrorException) throw err;
        this.logger.error('Failed to restore stock:', err);
        await compensateRestoredStock();
        await rollbackOrderStatus();
        throw new InternalServerErrorException('Gagal mengembalikan stok, status dikembalikan');
      }
    }

    // 3. Restore promo usage (non-blocking)
    if (['cancelled', 'refunded'].includes(status) && currentOrder.promo_code && Number(currentOrder.discount) > 0) {
      await restorePromoUsage(supabase, currentOrder.promo_code);
      this.logger.log(`Promo usage restored for code ${currentOrder.promo_code} (order ${orderId})`);
    }

    // 3b. Cancel active Midtrans transaction when cancelling a pending order
    if (status === 'cancelled' && currentStatus === 'pending') {
      await this.paymentService?.cancelMidtransTransaction(orderId);
    }

    // 4. Audit log
    if (caller) {
      await this.auditService.log({
        user_id: caller.id,
        user_email: caller.email,
        user_role: caller.role,
        action: 'update_order_status',
        entity_type: 'order',
        entity_id: orderId,
        details: { from: currentStatus, to: status },
      });
    }

    return { success: true, order: data };
  }

  async changeUserRole(userId: string, newRole: string, caller: CurrentUserPayload) {
    if (userId === caller.id) {
      throw new ConflictException('Tidak dapat mengubah role sendiri.');
    }
    if (!['admin', 'user'].includes(newRole)) {
      throw new ConflictException('Role tidak valid.');
    }
    const { data, error } = await this.supabaseService.adminClient
      .from('users')
      .update({ role: newRole })
      .eq('id_user', userId)
      .eq('role', 'admin')
      .select('id_user, role')
      .maybeSingle();
    if (error) {
      if (error.code === 'PGRST116') {
        throw new ConflictException('User tidak ditemukan atau role tidak dapat diubah.');
      }
      this.logger.error('Failed to change user role:', error.message);
      throw new InternalServerErrorException('Gagal mengubah role');
    }
    if (!data) {
      throw new ConflictException('User tidak ditemukan atau role tidak dapat diubah.');
    }

    await this.auditService.log({
      user_id: caller.id, user_email: caller.email, user_role: caller.role,
      action: newRole === 'user' ? 'delete_admin' : 'create_admin',
      entity_type: 'admin', entity_id: userId,
      details: { newRole },
    });

    return { success: true, user: data };
  }

  async createProduct(dto: CreateProductDto, caller?: CurrentUserPayload) {
    const supabase = this.supabaseService.adminClient;
    const namaProduk = dto.nama_produk.trim();
    const deskripsi = (dto.deskripsi || '').trim();
    const ukuran = dto.ukuran.trim();

    if (!namaProduk) throw new BadRequestException('Nama produk wajib diisi.');
    if (!ukuran) throw new BadRequestException('Ukuran / varian wajib diisi.');

    let finalImg = dto.img?.trim() || null;
    let finalFoto2 = dto.foto_2?.trim() || null;
    let finalFoto3 = dto.foto_3?.trim() || null;

    const { data: existingProduct, error: searchError } = await supabase
      .from('produk')
      .select('id')
      .ilike('nama_produk', escapeIlike(namaProduk))
      .maybeSingle();

    if (searchError && searchError.code !== 'PGRST116') {
      throw new InternalServerErrorException(`Gagal mengecek produk: ${searchError.message}`);
    }

    if (existingProduct?.id && (!finalImg || !finalFoto2 || !finalFoto3)) {
      const { data: existingVariant } = await supabase
        .from('produk_varian')
        .select('img, foto_2, foto_3')
        .eq('produk_id', existingProduct.id)
        .not('img', 'is', null)
        .limit(1)
        .maybeSingle();
      if (!finalImg && existingVariant?.img) finalImg = existingVariant.img;
      if (!finalFoto2 && existingVariant?.foto_2) finalFoto2 = existingVariant.foto_2;
      if (!finalFoto3 && existingVariant?.foto_3) finalFoto3 = existingVariant.foto_3;
    }

    if (!existingProduct?.id) {
      if (!finalImg) throw new BadRequestException('Produk baru wajib memiliki Foto Utama.');
      if (!finalFoto2) throw new BadRequestException('Produk baru wajib memiliki Foto Detail.');
    }

    let productId = existingProduct?.id ?? '';
    let createdNewParent = false;

    if (!productId) {
      const baseSlug =
        namaProduk
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || `produk-${Date.now()}`;

      const { data: slugMatch, error: slugError } = await supabase
        .from('produk')
        .select('id')
        .eq('slug', baseSlug)
        .maybeSingle();

      if (slugError) {
        this.logger.error('Failed to check product slug uniqueness:', slugError.message);
        throw new InternalServerErrorException('Gagal mengecek slug produk');
      }

      const slug = slugMatch ? `${baseSlug}-${crypto.randomBytes(3).toString('hex')}` : baseSlug;

      let { data: newProduct, error: productError } = await supabase
        .from('produk')
        .insert([{ nama_produk: namaProduk, deskripsi, slug }])
        .select('id')
        .single();

      // Retry once with random suffix on concurrent slug unique collision (PG 23505)
      if (productError?.code === '23505') {
        const retrySlug = `${baseSlug}-${crypto.randomBytes(4).toString('hex')}`;
        ({ data: newProduct, error: productError } = await supabase
          .from('produk')
          .insert([{ nama_produk: namaProduk, deskripsi, slug: retrySlug }])
          .select('id')
          .single());
      }

      if (productError || !newProduct?.id) {
        this.logger.error('Failed to insert parent product:', productError?.message);
        throw new InternalServerErrorException(`Gagal menyimpan produk: ${productError?.message || 'ID tidak ditemukan'}`);
      }
      productId = newProduct.id;
      createdNewParent = true;
    }

    const { data: variant, error: variantError } = await supabase
      .from('produk_varian')
      .insert([{
        produk_id: productId,
        ukuran,
        price: dto.price,
        stok: dto.stok,
        berat: dto.berat,
        tinggi: dto.tinggi,
        diameter: dto.diameter,
        img: finalImg || '',
        foto_2: finalFoto2,
        foto_3: finalFoto3,
      }])
      .select('id, produk_id, ukuran, price, stok, berat, tinggi, diameter, img, foto_2, foto_3')
      .single();

    if (variantError || !variant) {
      if (createdNewParent) {
        const { error: cleanupErr } = await supabase.from('produk').delete().eq('id', productId);
        if (cleanupErr) {
          this.logger.error(`Failed to clean up orphan parent product ${productId}: ${cleanupErr.message}`);
        }
      }
      throw new InternalServerErrorException(`Gagal menyimpan varian produk: ${variantError?.message || 'Database error'}`);
    }

    if (caller) {
      await this.auditService.log({
        user_id: caller.id,
        user_email: caller.email,
        user_role: caller.role,
        action: 'create_product',
        entity_type: 'product',
        entity_id: variant.id,
        details: { nama_produk: namaProduk, ukuran, price: dto.price, stok: dto.stok },
      });
    }

    return { success: true, data: variant };
  }

  async updateProduct(variantId: string, dto: UpdateProductDto, caller?: CurrentUserPayload) {
    const supabase = this.supabaseService.adminClient;

    const { data: existing, error: fetchError } = await supabase
      .from('produk_varian')
      .select('id, produk_id, ukuran, price, stok, img, foto_2, foto_3, produk(nama_produk, deskripsi)')
      .eq('id', variantId)
      .maybeSingle();

    if (fetchError) throw new InternalServerErrorException(fetchError.message);
    if (!existing) throw new NotFoundException('Varian produk tidak ditemukan');

    const joinedProduk = existing.produk as unknown as { nama_produk?: string; deskripsi?: string } | null;

    const parentUpdate: Record<string, unknown> = {};
    if (dto.nama_produk !== undefined) {
      const trimmedNama = dto.nama_produk.trim();
      if (!trimmedNama) throw new BadRequestException('Nama produk tidak boleh kosong.');
      parentUpdate.nama_produk = trimmedNama;
    }
    if (dto.deskripsi !== undefined) parentUpdate.deskripsi = dto.deskripsi.trim();

    const variantUpdate: Record<string, unknown> = {};
    if (dto.ukuran !== undefined) {
      const trimmedUkuran = dto.ukuran.trim();
      if (!trimmedUkuran) throw new BadRequestException('Ukuran / varian tidak boleh kosong.');
      variantUpdate.ukuran = trimmedUkuran;
    }
    if (dto.price !== undefined) variantUpdate.price = dto.price;
    if (dto.stok !== undefined) variantUpdate.stok = dto.stok;
    if (dto.berat !== undefined) variantUpdate.berat = dto.berat;
    if (dto.tinggi !== undefined) variantUpdate.tinggi = dto.tinggi;
    if (dto.diameter !== undefined) variantUpdate.diameter = dto.diameter;
    if (dto.img !== undefined) variantUpdate.img = dto.img;
    if (dto.foto_2 !== undefined) variantUpdate.foto_2 = dto.foto_2 === '' ? null : dto.foto_2;
    if (dto.foto_3 !== undefined) variantUpdate.foto_3 = dto.foto_3 === '' ? null : dto.foto_3;

    let parentUpdated = false;
    if (Object.keys(parentUpdate).length > 0) {
      const { error: parentError } = await supabase
        .from('produk')
        .update(parentUpdate)
        .eq('id', existing.produk_id);
      if (parentError) throw new InternalServerErrorException(`Gagal memperbarui data induk: ${parentError.message}`);
      parentUpdated = true;
    }

    const rollbackParentUpdate = async () => {
      if (!parentUpdated || !joinedProduk) return;
      const restore: Record<string, unknown> = {};
      if ('nama_produk' in parentUpdate && joinedProduk.nama_produk !== undefined) {
        restore.nama_produk = joinedProduk.nama_produk;
      }
      if ('deskripsi' in parentUpdate && joinedProduk.deskripsi !== undefined) {
        restore.deskripsi = joinedProduk.deskripsi;
      }
      if (Object.keys(restore).length > 0) {
        const { error: rbErr } = await supabase.from('produk').update(restore).eq('id', existing.produk_id);
        if (rbErr) {
          this.logger.error(`Failed to roll back parent product ${existing.produk_id}: ${rbErr.message}`);
        }
      }
    };

    let updated: Record<string, unknown>;
    if (Object.keys(variantUpdate).length > 0) {
      const { data: variantData, error: variantError } = await supabase
        .from('produk_varian')
        .update(variantUpdate)
        .eq('id', variantId)
        .select(VARIANT_SELECT_FIELDS)
        .maybeSingle();
      if (variantError) {
        await rollbackParentUpdate();
        throw new InternalServerErrorException(`Gagal memperbarui varian: ${variantError.message}`);
      }
      if (!variantData) {
        await rollbackParentUpdate();
        throw new NotFoundException('Varian produk tidak ditemukan');
      }
      updated = variantData as unknown as Record<string, unknown>;
    } else {
      const { data: freshVariant, error: refetchError } = await supabase
        .from('produk_varian')
        .select(VARIANT_SELECT_FIELDS)
        .eq('id', variantId)
        .maybeSingle();
      if (refetchError) {
        throw new InternalServerErrorException(`Gagal memuat varian terbaru: ${refetchError.message}`);
      }
      if (!freshVariant) {
        throw new NotFoundException('Varian produk tidak ditemukan');
      }
      updated = freshVariant as unknown as Record<string, unknown>;
    }

    if (caller) {
      await this.auditService.log({
        user_id: caller.id,
        user_email: caller.email,
        user_role: caller.role,
        action: 'update_product',
        entity_type: 'product',
        entity_id: variantId,
        details: {
          nama_produk: dto.nama_produk?.trim() ?? joinedProduk?.nama_produk ?? '',
          ukuran: dto.ukuran?.trim() ?? existing.ukuran,
          price: dto.price ?? existing.price,
          stok: dto.stok ?? existing.stok,
        },
      });
    }

    return {
      success: true,
      data: updated,
      oldImages: { img: existing.img, foto_2: existing.foto_2, foto_3: existing.foto_3 },
    };
  }

  async deleteProduct(variantId: string, caller?: CurrentUserPayload) {
    const supabase = this.supabaseService.adminClient;

    const { data: existing, error: fetchError } = await supabase
      .from('produk_varian')
      .select('id, produk_id, ukuran, img, foto_2, foto_3, produk(nama_produk)')
      .eq('id', variantId)
      .maybeSingle();

    if (fetchError) throw new InternalServerErrorException(fetchError.message);
    if (!existing) throw new NotFoundException('Varian produk tidak ditemukan');

    const { data: deletedRows, error: deleteError } = await supabase
      .from('produk_varian')
      .delete()
      .eq('id', variantId)
      .select('id');
    if (deleteError) throw new InternalServerErrorException(`Gagal menghapus produk: ${deleteError.message}`);
    if (!deletedRows?.length) throw new NotFoundException('Varian produk tidak ditemukan');

    const { count, error: countError } = await supabase
      .from('produk_varian')
      .select('*', { count: 'exact', head: true })
      .eq('produk_id', existing.produk_id);

    if (!countError && count === 0) {
      const { error: parentDeleteErr } = await supabase.from('produk').delete().eq('id', existing.produk_id);
      if (parentDeleteErr) {
        this.logger.warn(`Failed to delete orphan parent product ${existing.produk_id}: ${parentDeleteErr.message}`);
      }
    }

    const joinedProduk = existing.produk as unknown as { nama_produk?: string } | null;
    if (caller) {
      await this.auditService.log({
        user_id: caller.id,
        user_email: caller.email,
        user_role: caller.role,
        action: 'delete_product',
        entity_type: 'product',
        entity_id: variantId,
        details: {
          nama_produk: joinedProduk?.nama_produk ?? '',
          ukuran: existing.ukuran,
        },
      });
    }

    return {
      success: true,
      deletedImages: { img: existing.img, foto_2: existing.foto_2, foto_3: existing.foto_3 },
    };
  }
}
