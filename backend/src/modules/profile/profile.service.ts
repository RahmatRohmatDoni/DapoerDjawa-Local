import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateAddressDto, UpdateAddressDto, UpdateProfileDto } from './dto/profile.dto';

@Injectable()
export class ProfileService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id_user: userId },
      select: {
        id_user: true,
        email: true,
        nama_user: true,
        no_hp: true,
        alamat: true,
        role: true,
        avatar_url: true,
        created_at: true,
      },
    });
    if (!user) throw new NotFoundException('Profil pengguna tidak ditemukan');
    return {
      id: user.id_user,
      email: user.email,
      nama_user: user.nama_user,
      no_hp: user.no_hp,
      alamat: user.alamat,
      role: user.role.trim().toLowerCase(),
      avatar_url: user.avatar_url,
      created_at: user.created_at,
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const data: { nama_user?: string; no_hp?: string | null; alamat?: string | null } = {};
    if (dto.nama_user !== undefined) {
      const trimmed = dto.nama_user.trim();
      if (!trimmed) throw new BadRequestException('Nama tidak boleh kosong');
      data.nama_user = trimmed;
    }
    if (dto.no_hp !== undefined) {
      data.no_hp = dto.no_hp.trim() || null;
    }
    if (dto.alamat !== undefined) {
      data.alamat = dto.alamat.trim() || null;
    }
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Tidak ada data yang diubah');
    }

    const updated = await this.prisma.user.update({
      where: { id_user: userId },
      data,
      select: {
        id_user: true,
        email: true,
        nama_user: true,
        no_hp: true,
        alamat: true,
        role: true,
        avatar_url: true,
      },
    });

    return {
      success: true,
      data: {
        id: updated.id_user,
        email: updated.email,
        nama_user: updated.nama_user,
        no_hp: updated.no_hp,
        alamat: updated.alamat,
        role: updated.role.trim().toLowerCase(),
        avatar_url: updated.avatar_url,
      },
    };
  }

  async getAddresses(userId: string) {
    return this.prisma.address.findMany({
      where: { user_id: userId },
      orderBy: [{ is_default: 'desc' }, { created_at: 'desc' }],
    });
  }

  async createAddress(userId: string, dto: CreateAddressDto) {
    return this.prisma.$transaction(async (tx) => {
      const existingCount = await tx.address.count({ where: { user_id: userId } });
      const shouldBeDefault = dto.is_default === true || existingCount === 0;

      if (shouldBeDefault) {
        await tx.address.updateMany({
          where: { user_id: userId, is_default: true },
          data: { is_default: false },
        });
      }

      return tx.address.create({
        data: {
          user_id: userId,
          label: dto.label?.trim() || 'Rumah',
          recipient_name: dto.recipient_name.trim(),
          phone: dto.phone.trim(),
          street: dto.street.trim(),
          postal_code: dto.postal_code.trim(),
          destination_id: dto.destination_id.trim(),
          destination_label: dto.destination_label.trim(),
          is_default: shouldBeDefault,
        },
      });
    });
  }

  async updateAddress(userId: string, addressId: string, dto: UpdateAddressDto) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({
        where: { id: addressId, user_id: userId },
      });
      if (!existing) throw new NotFoundException('Alamat tidak ditemukan');

      let resolvedIsDefault = dto.is_default;

      if (dto.is_default === true) {
        await tx.address.updateMany({
          where: { user_id: userId, is_default: true },
          data: { is_default: false },
        });
      } else if (dto.is_default === false && existing.is_default) {
        const other = await tx.address.findFirst({
          where: { user_id: userId, id: { not: addressId } },
          orderBy: { created_at: 'desc' },
        });
        if (other) {
          await tx.address.update({
            where: { id: other.id },
            data: { is_default: true },
          });
        } else {
          resolvedIsDefault = true;
        }
      }

      return tx.address.update({
        where: { id: addressId },
        data: {
          ...(dto.label !== undefined ? { label: dto.label.trim() || 'Rumah' } : {}),
          ...(dto.recipient_name !== undefined ? { recipient_name: dto.recipient_name.trim() } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
          ...(dto.street !== undefined ? { street: dto.street.trim() } : {}),
          ...(dto.postal_code !== undefined ? { postal_code: dto.postal_code.trim() } : {}),
          ...(dto.destination_id !== undefined ? { destination_id: dto.destination_id.trim() } : {}),
          ...(dto.destination_label !== undefined ? { destination_label: dto.destination_label.trim() } : {}),
          ...(resolvedIsDefault !== undefined ? { is_default: resolvedIsDefault } : {}),
        },
      });
    });
  }

  async setDefaultAddress(userId: string, addressId: string) {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({
        where: { id: addressId, user_id: userId },
      });
      if (!existing) throw new NotFoundException('Alamat tidak ditemukan');

      await tx.address.updateMany({
        where: { user_id: userId, is_default: true },
        data: { is_default: false },
      });
      await tx.address.update({
        where: { id: addressId },
        data: { is_default: true },
      });
    });

    return { success: true };
  }

  async deleteAddress(userId: string, addressId: string) {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({
        where: { id: addressId, user_id: userId },
      });
      if (!existing) throw new NotFoundException('Alamat tidak ditemukan');

      await tx.address.delete({ where: { id: addressId } });
      if (existing.is_default) {
        const next = await tx.address.findFirst({
          where: { user_id: userId },
          orderBy: { created_at: 'desc' },
        });
        if (next) {
          await tx.address.update({
            where: { id: next.id },
            data: { is_default: true },
          });
        }
      }
    });

    return { success: true };
  }
}
