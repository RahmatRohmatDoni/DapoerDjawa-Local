import { BadRequestException, ForbiddenException, InternalServerErrorException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { AuthService } from './auth.service';
import { SupabaseService } from '../../config/supabase.config';

describe('AuthService', () => {
  let service: AuthService;
  let mockDeleteUser: jest.Mock;
  let mockMaybeSingle: jest.Mock;

  beforeEach(async () => {
    mockDeleteUser = jest.fn();
    mockMaybeSingle = jest.fn().mockResolvedValue({ data: { role: 'user' }, error: null });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: SupabaseService,
          useValue: {
            adminClient: {
              auth: { admin: { deleteUser: mockDeleteUser } },
              from: jest.fn().mockReturnValue({
                select: jest.fn().mockReturnValue({
                  eq: jest.fn().mockReturnValue({
                    maybeSingle: mockMaybeSingle,
                  }),
                }),
              }),
            },
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('rejectOAuthUser', () => {
    it('throws BadRequestException for @gmail.com email', async () => {
      await expect(
        service.rejectOAuthUser('user-1', 'test@gmail.com'),
      ).rejects.toThrow(BadRequestException);

      expect(mockDeleteUser).not.toHaveBeenCalled();
    });

    it('throws BadRequestException for uppercase @GMAIL.COM email (case-insensitive)', async () => {
      await expect(
        service.rejectOAuthUser('user-5', '  test@GMAIL.COM  '),
      ).rejects.toThrow(BadRequestException);

      expect(mockDeleteUser).not.toHaveBeenCalled();
    });

    it('throws BadRequestException when email is missing or empty', async () => {
      await expect(service.rejectOAuthUser('user-6', '')).rejects.toThrow(BadRequestException);
      await expect(service.rejectOAuthUser('user-6', '   ')).rejects.toThrow(BadRequestException);
      await expect(service.rejectOAuthUser('user-6', undefined)).rejects.toThrow(BadRequestException);

      expect(mockDeleteUser).not.toHaveBeenCalled();
    });

    it('refuses with ForbiddenException when account is an admin', async () => {
      mockMaybeSingle.mockResolvedValueOnce({ data: { role: 'admin' }, error: null });

      await expect(
        service.rejectOAuthUser('admin-1', 'admin@company.com'),
      ).rejects.toThrow(ForbiddenException);

      expect(mockDeleteUser).not.toHaveBeenCalled();
    });

    it('refuses with ForbiddenException when account is an owner', async () => {
      mockMaybeSingle.mockResolvedValueOnce({ data: { role: 'OWNER' }, error: null });

      await expect(
        service.rejectOAuthUser('owner-1', 'owner@company.com'),
      ).rejects.toThrow(ForbiddenException);

      expect(mockDeleteUser).not.toHaveBeenCalled();
    });

    it('throws InternalServerErrorException if profile lookup fails', async () => {
      mockMaybeSingle.mockResolvedValueOnce({ data: null, error: { message: 'db down' } });

      await expect(
        service.rejectOAuthUser('user-7', 'test@yahoo.com'),
      ).rejects.toThrow(InternalServerErrorException);

      expect(mockDeleteUser).not.toHaveBeenCalled();
    });

    it('deletes non-gmail user successfully', async () => {
      mockDeleteUser.mockResolvedValue({ error: null });

      const result = await service.rejectOAuthUser('user-2', 'test@yahoo.com');

      expect(mockDeleteUser).toHaveBeenCalledWith('user-2');
      expect(result).toEqual({
        success: true,
        message: 'Akun non-gmail berhasil dihapus.',
      });
    });

    it('deletes non-gmail user when no public.users row exists yet', async () => {
      mockMaybeSingle.mockResolvedValueOnce({ data: null, error: null });
      mockDeleteUser.mockResolvedValue({ error: null });

      const result = await service.rejectOAuthUser('user-new', 'new@yahoo.com');

      expect(mockDeleteUser).toHaveBeenCalledWith('user-new');
      expect(result.success).toBe(true);
    });

    it('throws BadRequestException when Supabase delete fails', async () => {
      mockDeleteUser.mockResolvedValue({
        error: { message: 'User not found' },
      });

      await expect(
        service.rejectOAuthUser('user-3', 'test@outlook.com'),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects subdomain gmail addresses (not @gmail.com)', async () => {
      mockDeleteUser.mockResolvedValue({ error: null });

      // user@mail.gmail.com is NOT @gmail.com
      const result = await service.rejectOAuthUser('user-4', 'test@mail.gmail.com');

      expect(mockDeleteUser).toHaveBeenCalledWith('user-4');
      expect(result.success).toBe(true);
    });
  });
});
