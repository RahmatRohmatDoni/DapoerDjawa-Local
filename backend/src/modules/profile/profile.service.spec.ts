import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { PrismaService } from '../../prisma/prisma.service';
import { CreateAddressDto, UpdateProfileDto } from './dto/profile.dto';
import { ProfileService } from './profile.service';

describe('ProfileService', () => {
  let service: ProfileService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      user: { findUnique: jest.fn(), update: jest.fn() },
      address: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
      },
      $transaction: jest.fn(async (arg: unknown) => {
        if (typeof arg === 'function') return (arg as (tx: unknown) => Promise<unknown>)(prisma);
        return Promise.all(arg as Promise<unknown>[]);
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [ProfileService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<ProfileService>(ProfileService);
  });

  it('gets and updates user profile', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(service.getProfile('u1')).rejects.toThrow(NotFoundException);

    prisma.user.findUnique.mockResolvedValueOnce({
      id_user: 'u1',
      email: 'u@gmail.com',
      nama_user: 'Budi',
      no_hp: null,
      alamat: null,
      role: 'USER',
      avatar_url: null,
      created_at: new Date(),
    });
    const prof = await service.getProfile('u1');
    expect(prof.role).toBe('user');

    await expect(service.updateProfile('u1', {})).rejects.toThrow(BadRequestException);

    prisma.user.update.mockResolvedValue({
      id_user: 'u1',
      email: 'u@gmail.com',
      nama_user: 'Budi Baru',
      no_hp: '0812',
      alamat: 'Balikpapan',
      role: 'user',
      avatar_url: null,
    });
    const updated = await service.updateProfile('u1', { nama_user: 'Budi Baru', no_hp: '0812', alamat: 'Balikpapan' });
    expect(updated.data.nama_user).toBe('Budi Baru');
  });

  it('manages addresses and promotes next default on deletion', async () => {
    prisma.address.findMany.mockResolvedValue([]);
    expect(await service.getAddresses('u1')).toEqual([]);

    prisma.address.count.mockResolvedValue(0);
    prisma.address.updateMany.mockResolvedValue({ count: 0 });
    prisma.address.create.mockResolvedValue({ id: 'a1', is_default: true });
    const created = await service.createAddress('u1', {
      label: 'Rumah',
      recipient_name: 'Budi',
      phone: '08123456789',
      street: 'Jl. Sudirman 10',
      postal_code: '76114',
      destination_id: 'AREA-1',
      destination_label: 'Balikpapan Selatan',
    });
    expect(created.is_default).toBe(true);

    prisma.address.findFirst.mockResolvedValue({ id: 'a1', is_default: true });
    prisma.address.update.mockResolvedValue({ id: 'a1', label: 'Kantor' });
    const upd = await service.updateAddress('u1', 'a1', { label: 'Kantor', is_default: true });
    expect(upd.label).toBe('Kantor');

    expect(await service.setDefaultAddress('u1', 'a1')).toEqual({ success: true });

    prisma.address.delete.mockResolvedValue({});
    prisma.address.findFirst
      .mockResolvedValueOnce({ id: 'a1', is_default: true })
      .mockResolvedValueOnce({ id: 'a2', is_default: false });
    expect(await service.deleteAddress('u1', 'a1')).toEqual({ success: true });
    expect(prisma.address.update).toHaveBeenCalledWith({
      where: { id: 'a2' },
      data: { is_default: true },
    });
  });

  it('preserves default-address invariant when setting is_default: false on current default address', async () => {
    // Only address: keeps is_default true
    prisma.address.findFirst
      .mockResolvedValueOnce({ id: 'a1', is_default: true })
      .mockResolvedValueOnce(null);
    prisma.address.update.mockResolvedValueOnce({ id: 'a1', is_default: true });

    await service.updateAddress('u1', 'a1', { is_default: false });
    expect(prisma.address.update).toHaveBeenCalledWith({
      where: { id: 'a1' },
      data: { is_default: true },
    });

    // Multiple addresses: promotes another address to default before unsetting current
    prisma.address.update.mockClear();
    prisma.address.findFirst
      .mockResolvedValueOnce({ id: 'a1', is_default: true })
      .mockResolvedValueOnce({ id: 'a2', is_default: false });
    prisma.address.update
      .mockResolvedValueOnce({ id: 'a2', is_default: true })
      .mockResolvedValueOnce({ id: 'a1', is_default: false });

    await service.updateAddress('u1', 'a1', { is_default: false });
    expect(prisma.address.update).toHaveBeenNthCalledWith(1, {
      where: { id: 'a2' },
      data: { is_default: true },
    });
    expect(prisma.address.update).toHaveBeenNthCalledWith(2, {
      where: { id: 'a1' },
      data: { is_default: false },
    });
  });

  it('throws NotFoundException inside transaction when address does not exist', async () => {
    prisma.address.findFirst.mockResolvedValue(null);
    await expect(service.updateAddress('u1', 'missing', { label: 'X' })).rejects.toThrow(NotFoundException);
    await expect(service.setDefaultAddress('u1', 'missing')).rejects.toThrow(NotFoundException);
    await expect(service.deleteAddress('u1', 'missing')).rejects.toThrow(NotFoundException);
  });

  it('trims whitespace in Profile & Address DTOs and returns Indonesian validation message', async () => {
    const profileDto = plainToInstance(UpdateProfileDto, { nama_user: ' A ', no_hp: '1234' });
    const profileErrors = await validate(profileDto);
    expect(profileErrors).toHaveLength(2);
    expect(profileErrors.find((e) => e.property === 'nama_user')?.constraints?.minLength).toBe(
      'Nama minimal 2 karakter',
    );
    expect(profileErrors.find((e) => e.property === 'no_hp')?.constraints?.matches).toBe(
      'Format nomor HP tidak valid',
    );

    const validClearPhone = plainToInstance(UpdateProfileDto, { no_hp: '' });
    expect(await validate(validClearPhone)).toHaveLength(0);

    const addrDto = plainToInstance(CreateAddressDto, {
      recipient_name: '   ',
      phone: '08123456789',
      street: '     ',
      postal_code: '76114',
      destination_id: '   ',
      destination_label: '   ',
    });
    const addrErrors = await validate(addrDto);
    const failedProps = addrErrors.map((e) => e.property);
    expect(failedProps).toEqual(
      expect.arrayContaining(['recipient_name', 'street', 'destination_id', 'destination_label']),
    );
  });
});
