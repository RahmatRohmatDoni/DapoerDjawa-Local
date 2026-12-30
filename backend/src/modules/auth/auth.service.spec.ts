import * as crypto from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';

import { EventsService } from '../../common/events/events.service';
import { MailService } from '../../common/mail/mail.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { ChangePasswordDto, RegisterDto } from './dto/auth.dto';

describe('AuthService', () => {
  const JWT_SECRET = 'unit-test-jwt-secret-key-at-least-32-chars';
  let service: AuthService;
  let configValues: Record<string, string | undefined>;
  let configService: { get: jest.Mock };
  let eventsService: { disconnectUser: jest.Mock };
  let prisma: {
    user: { findUnique: jest.Mock; create: jest.Mock; update: jest.Mock };
    otpCode: { findFirst: jest.Mock; create: jest.Mock; update: jest.Mock; updateMany: jest.Mock };
    authSession: { findUnique: jest.Mock; create: jest.Mock; update: jest.Mock; updateMany: jest.Mock };
    passwordReset: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    adminInvite: { findUnique: jest.Mock; update: jest.Mock; updateMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let mailService: {
    sendOtpEmail: jest.Mock;
    sendPasswordResetEmail: jest.Mock;
  };

  const baseUser = {
    id_user: 'user-1',
    email: 'budi@gmail.com',
    nama_user: 'Budi',
    no_hp: '08123456789',
    alamat: 'Balikpapan',
    role: 'user',
    avatar_url: null,
    password_hash: '',
    is_active: true,
    email_verified_at: new Date('2026-01-01T00:00:00Z'),
    token_version: 0,
    created_at: new Date('2026-01-01T00:00:00Z'),
  };

  beforeEach(async () => {
    baseUser.password_hash = await bcrypt.hash('secret123', 4);
    prisma = {
      user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
      otpCode: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
      authSession: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
      passwordReset: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      adminInvite: { findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
      $transaction: jest.fn(async (arg: unknown) => {
        if (typeof arg === 'function') {
          return (arg as (tx: unknown) => unknown)(prisma);
        }
        return Promise.all(arg as Promise<unknown>[]);
      }),
    };
    mailService = {
      sendOtpEmail: jest.fn().mockResolvedValue(undefined),
      sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
    };
    eventsService = {
      disconnectUser: jest.fn(),
    };
    configValues = {
      JWT_SECRET,
      AUTH_ALLOWED_EMAIL_DOMAINS: 'gmail.com',
      AUTH_DEV_FIXED_OTP: '123456',
      FRONTEND_URL: 'http://localhost:3000',
      MAIL_DRIVER: 'mailpit',
      NODE_ENV: 'test',
    };
    configService = {
      get: jest.fn((key: string, fallback?: string) =>
        key in configValues && configValues[key] !== undefined ? configValues[key] : fallback,
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: configService },
        { provide: MailService, useValue: mailService },
        { provide: EventsService, useValue: eventsService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('register & OTP', () => {
    it('rejects non-@gmail.com email addresses and defaults empty AUTH_ALLOWED_EMAIL_DOMAINS to gmail.com', async () => {
      await expect(
        service.register({
          email: 'user@yahoo.com',
          password: 'password123',
          nama_user: 'User',
        }),
      ).rejects.toThrow(BadRequestException);

      // Empty string should NOT disable domain restriction
      configValues.AUTH_ALLOWED_EMAIL_DOMAINS = '';
      await expect(
        service.register({
          email: 'user@yahoo.com',
          password: 'password123',
          nama_user: 'User',
        }),
      ).rejects.toThrow(BadRequestException);

      // Comma-only config falls back safely to gmail.com
      configValues.AUTH_ALLOWED_EMAIL_DOMAINS = ',,,';
      await expect(
        service.register({
          email: 'user@yahoo.com',
          password: 'password123',
          nama_user: 'User',
        }),
      ).rejects.toThrow(BadRequestException);

      // Explicit '*' disables restriction
      configValues.AUTH_ALLOWED_EMAIL_DOMAINS = '*';
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({ ...baseUser, email: 'user@yahoo.com', email_verified_at: null });
      prisma.otpCode.updateMany.mockResolvedValue({ count: 0 });
      prisma.otpCode.create.mockResolvedValue({ id: 'otp-1' });
      const res = await service.register({
        email: 'user@yahoo.com',
        password: 'password123',
        nama_user: 'User',
      });
      expect(res.success).toBe(true);
    });

    it('ignores AUTH_DEV_FIXED_OTP when NODE_ENV is production', async () => {
      configValues.NODE_ENV = 'production';
      configValues.AUTH_DEV_FIXED_OTP = '000000';
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({ ...baseUser, email_verified_at: null });
      prisma.otpCode.updateMany.mockResolvedValue({ count: 0 });
      prisma.otpCode.create.mockResolvedValue({ id: 'otp-1' });

      await service.register({
        email: 'budi@gmail.com',
        password: 'password123',
        nama_user: 'Budi',
      });

      const sentCode = mailService.sendOtpEmail.mock.calls[0][2];
      expect(sentCode).toMatch(/^[0-9]{6}$/);
      expect(sentCode).not.toBe('000000');
    });

    it('throws ConflictException when email is already verified or pending admin invite', async () => {
      prisma.user.findUnique.mockResolvedValueOnce(baseUser);
      await expect(
        service.register({
          email: 'budi@gmail.com',
          password: 'password123',
          nama_user: 'Budi',
        }),
      ).rejects.toThrow(ConflictException);

      // Pending unverified admin invite must NOT be overwritten
      prisma.user.findUnique.mockResolvedValueOnce({
        ...baseUser,
        role: 'admin',
        password_hash: null,
        email_verified_at: null,
        is_active: true,
      });
      await expect(
        service.register({
          email: 'budi@gmail.com',
          password: 'password123',
          nama_user: 'Attacker',
        }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('throws ForbiddenException when unverified existing user is inactive, and enforces OTP cooldown on re-register', async () => {
      prisma.user.findUnique.mockResolvedValueOnce({
        ...baseUser,
        email_verified_at: null,
        is_active: false,
      });
      await expect(
        service.register({
          email: 'budi@gmail.com',
          password: 'password123',
          nama_user: 'Budi',
        }),
      ).rejects.toThrow(ForbiddenException);

      prisma.user.findUnique.mockResolvedValueOnce({
        ...baseUser,
        email_verified_at: null,
        is_active: true,
      });
      prisma.otpCode.findFirst.mockResolvedValueOnce({
        created_at: new Date(Date.now() - 5_000),
      });
      await expect(
        service.register({
          email: 'budi@gmail.com',
          password: 'password123',
          nama_user: 'Budi',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('creates unverified user, stores hashed OTP, sends OTP email, and adapts message to MAIL_DRIVER', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({ ...baseUser, email_verified_at: null });
      prisma.otpCode.updateMany.mockResolvedValue({ count: 0 });
      prisma.otpCode.create.mockResolvedValue({ id: 'otp-1' });

      configValues.MAIL_DRIVER = 'smtp';
      const res = await service.register({
        email: '  Budi@GMAIL.com ',
        password: 'password123',
        nama_user: 'Budi',
      });

      expect(res.success).toBe(true);
      expect(res.email).toBe('budi@gmail.com');
      expect(res.message).not.toContain('localhost:8025');
      expect(mailService.sendOtpEmail).toHaveBeenCalledWith('budi@gmail.com', 'Budi', '123456');
    });

    it('verifies valid OTP atomically, marks email verified without forcing is_active, and rejects double-consume or inactive/admin user', async () => {
      const codeHash = crypto
        .createHmac('sha256', JWT_SECRET)
        .update('budi@gmail.com:123456')
        .digest('hex');
      const validOtp = {
        id: 'otp-1',
        email: 'budi@gmail.com',
        code_hash: codeHash,
        attempts: 0,
        expires_at: new Date(Date.now() + 60_000),
      };

      prisma.otpCode.findFirst.mockResolvedValue(validOtp);
      prisma.otpCode.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.user.findUnique.mockResolvedValueOnce({ ...baseUser, email_verified_at: null });
      prisma.user.update.mockResolvedValueOnce(baseUser);
      prisma.authSession.create.mockResolvedValueOnce({ id: 'sess-1' });

      const tokens = await service.verifyOtp({ email: 'budi@gmail.com', token: '123456' });

      expect(tokens.accessToken).toBeDefined();
      expect(tokens.refreshToken).toBeDefined();
      expect(tokens.user.email).toBe('budi@gmail.com');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id_user: 'user-1' },
        data: { email_verified_at: expect.any(Date) },
      });

      // Concurrent double-consume returns count: 0 -> BadRequestException
      prisma.otpCode.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(service.verifyOtp({ email: 'budi@gmail.com', token: '123456' })).rejects.toThrow(
        BadRequestException,
      );

      // Inactive user rejected inside transaction
      prisma.otpCode.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.user.findUnique.mockResolvedValueOnce({
        ...baseUser,
        email_verified_at: null,
        is_active: false,
      });
      await expect(service.verifyOtp({ email: 'budi@gmail.com', token: '123456' })).rejects.toThrow(
        ForbiddenException,
      );

      // Non-user role rejected inside transaction
      prisma.otpCode.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.user.findUnique.mockResolvedValueOnce({
        ...baseUser,
        role: 'admin',
        email_verified_at: null,
      });
      await expect(service.verifyOtp({ email: 'budi@gmail.com', token: '123456' })).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('increments attempts atomically and throws BadRequestException on wrong OTP', async () => {
      prisma.otpCode.findFirst.mockResolvedValue({
        id: 'otp-1',
        email: 'budi@gmail.com',
        code_hash: '0'.repeat(64),
        attempts: 0,
        expires_at: new Date(Date.now() + 60_000),
      });
      prisma.otpCode.updateMany.mockResolvedValue({ count: 1 });

      await expect(
        service.verifyOtp({ email: 'budi@gmail.com', token: '999999' }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.otpCode.updateMany).toHaveBeenCalledWith({
        where: { id: 'otp-1', consumed_at: null, attempts: { lt: 5 } },
        data: { attempts: { increment: 1 } },
      });
    });

    it('enforces role, active status, and resend cooldown in resendOtp', async () => {
      prisma.user.findUnique.mockResolvedValueOnce({
        ...baseUser,
        role: 'admin',
        email_verified_at: null,
      });
      await expect(service.resendOtp({ email: 'budi@gmail.com' })).rejects.toThrow(ConflictException);

      prisma.user.findUnique.mockResolvedValueOnce({
        ...baseUser,
        is_active: false,
        email_verified_at: null,
      });
      await expect(service.resendOtp({ email: 'budi@gmail.com' })).rejects.toThrow(ForbiddenException);

      prisma.user.findUnique.mockResolvedValue({ ...baseUser, email_verified_at: null });
      prisma.otpCode.findFirst.mockResolvedValueOnce({
        created_at: new Date(Date.now() - 5_000),
      });

      await expect(service.resendOtp({ email: 'budi@gmail.com' })).rejects.toThrow(
        BadRequestException,
      );

      prisma.otpCode.findFirst.mockResolvedValueOnce({
        created_at: new Date(Date.now() - 120_000),
      });
      prisma.otpCode.updateMany.mockResolvedValue({ count: 1 });
      prisma.otpCode.create.mockResolvedValue({ id: 'otp-2' });

      const res = await service.resendOtp({ email: 'budi@gmail.com' });
      expect(res.success).toBe(true);
      expect(mailService.sendOtpEmail).toHaveBeenCalled();
    });
  });

  describe('login, refresh, logout & password change', () => {
    it('logs in verified active user with correct password', async () => {
      prisma.user.findUnique.mockResolvedValue(baseUser);
      prisma.authSession.create.mockResolvedValue({ id: 'sess-1' });

      const res = await service.login({ email: 'budi@gmail.com', password: 'secret123' });

      expect(res.accessToken).toBeTruthy();
      expect(res.refreshToken).toBeTruthy();
      expect(res.user.id).toBe('user-1');
    });

    it('rejects bad password, inactive user, or unverified user', async () => {
      prisma.user.findUnique.mockResolvedValueOnce(baseUser);
      await expect(
        service.login({ email: 'budi@gmail.com', password: 'wrong' }),
      ).rejects.toThrow(UnauthorizedException);

      prisma.user.findUnique.mockResolvedValueOnce({ ...baseUser, is_active: false });
      await expect(
        service.login({ email: 'budi@gmail.com', password: 'secret123' }),
      ).rejects.toThrow(ForbiddenException);

      prisma.user.findUnique.mockResolvedValueOnce({ ...baseUser, email_verified_at: null });
      await expect(
        service.login({ email: 'budi@gmail.com', password: 'secret123' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rotates refresh token atomically inside interactive transaction and prevents concurrent double-refresh', async () => {
      const session = {
        id: 'sess-1',
        revoked_at: null,
        expires_at: new Date(Date.now() + 60_000),
        user_agent: 'jest',
        ip_address: '127.0.0.1',
        user: baseUser,
      };
      prisma.authSession.findUnique.mockResolvedValue(session);
      prisma.authSession.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.authSession.create.mockResolvedValueOnce({});

      const refreshed = await service.refresh('raw-refresh-token');
      expect(refreshed.accessToken).toBeTruthy();
      expect(refreshed.refreshToken).toBeTruthy();

      // Racing request sees count: 0 -> throws UnauthorizedException and does NOT mint new session
      prisma.authSession.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(service.refresh('raw-refresh-token')).rejects.toThrow(UnauthorizedException);
      expect(prisma.authSession.create).toHaveBeenCalledTimes(1);
    });

    it('revokes session and disconnects SSE stream on logout', async () => {
      prisma.authSession.findUnique.mockResolvedValue({ user_id: 'user-1' });
      prisma.authSession.updateMany.mockResolvedValue({ count: 1 });

      await service.logout('raw-refresh-token');

      expect(prisma.authSession.updateMany).toHaveBeenCalled();
      expect(eventsService.disconnectUser).toHaveBeenCalledWith('user-1');
    });

    it('AuthController.refresh clears cookies only on UnauthorizedException/ForbiddenException, not on 5xx errors', async () => {
      const mockAuthService = {
        refresh: jest.fn(),
      } as unknown as AuthService;
      const controller = new AuthController(mockAuthService, configService as unknown as ConfigService);
      const req = { cookies: { dd_refresh_token: 'tok' }, headers: {}, ip: '127.0.0.1' } as any;
      const res = { cookie: jest.fn(), clearCookie: jest.fn() } as any;

      (mockAuthService.refresh as jest.Mock).mockRejectedValueOnce(new Error('DB transient failure'));
      await expect(controller.refresh(req, res)).rejects.toThrow('DB transient failure');
      expect(res.clearCookie).not.toHaveBeenCalled();

      (mockAuthService.refresh as jest.Mock).mockRejectedValueOnce(
        new UnauthorizedException('Sesi berakhir'),
      );
      await expect(controller.refresh(req, res)).rejects.toThrow(UnauthorizedException);
      expect(res.clearCookie).toHaveBeenCalledTimes(2);
    });

    it('requires currentPassword in changePassword when user has password_hash, and disconnects SSE', async () => {
      prisma.user.findUnique.mockResolvedValue(baseUser);
      const me = await service.getMe('user-1');
      expect(me.email).toBe('budi@gmail.com');

      await expect(
        service.changePassword('user-1', {
          currentPassword: '',
          newPassword: 'newpassword123',
        }),
      ).rejects.toThrow(BadRequestException);

      prisma.authSession.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.update.mockResolvedValue({ ...baseUser, token_version: 1 });
      prisma.authSession.create.mockResolvedValue({ id: 'sess-2' });

      const changed = await service.changePassword('user-1', {
        currentPassword: 'secret123',
        newPassword: 'newpassword123',
      });
      expect(changed.accessToken).toBeTruthy();
      expect(eventsService.disconnectUser).toHaveBeenCalledWith('user-1');
    });
  });

  describe('forgotPassword, resetPassword & admin invite', () => {
    it('creates reset token with 60s cooldown, validates non-string query tokens safely, and resets atomically', async () => {
      prisma.user.findUnique.mockResolvedValue(baseUser);
      prisma.passwordReset.findFirst.mockResolvedValueOnce(null);
      prisma.passwordReset.updateMany.mockResolvedValue({ count: 0 });
      prisma.passwordReset.create.mockResolvedValue({ id: 'rst-1' });

      configValues.MAIL_DRIVER = 'smtp';
      const forgot = await service.forgotPassword({ email: 'budi@gmail.com' });
      expect(forgot.success).toBe(true);
      expect(forgot.message).not.toContain('localhost:8025');
      expect(mailService.sendPasswordResetEmail).toHaveBeenCalledTimes(1);

      // Second request within 60s returns generic success without sending another email
      prisma.passwordReset.findFirst.mockResolvedValueOnce({
        created_at: new Date(Date.now() - 10_000),
      });
      const throttledForgot = await service.forgotPassword({ email: 'budi@gmail.com' });
      expect(throttledForgot.success).toBe(true);
      expect(mailService.sendPasswordResetEmail).toHaveBeenCalledTimes(1);

      // Duplicate query param (?token=a&token=b -> string[]) returns 400 instead of 500 TypeError
      await expect(service.verifyResetToken(['a'.repeat(32), 'b'.repeat(32)])).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.verifyInviteToken(['a'.repeat(32), 'b'.repeat(32)])).rejects.toThrow(
        BadRequestException,
      );

      const rawToken = 'a'.repeat(32);
      const originalVerifiedAt = new Date('2025-06-01T00:00:00Z');
      prisma.passwordReset.findUnique.mockResolvedValue({
        id: 'rst-1',
        user_id: 'user-1',
        consumed_at: null,
        expires_at: new Date(Date.now() + 60_000),
        user: {
          id_user: 'user-1',
          email: 'budi@gmail.com',
          nama_user: 'Budi',
          is_active: true,
          email_verified_at: originalVerifiedAt,
        },
      });

      const verified = await service.verifyResetToken(rawToken);
      expect(verified.valid).toBe(true);

      prisma.passwordReset.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.user.findUnique.mockResolvedValueOnce({
        id_user: 'user-1',
        is_active: true,
        email_verified_at: originalVerifiedAt,
      });
      prisma.authSession.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.update.mockResolvedValue(baseUser);

      const resetRes = await service.resetPassword({ token: rawToken, password: 'newpassword123' });
      expect(resetRes.success).toBe(true);
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id_user: 'user-1' },
          data: expect.objectContaining({
            email_verified_at: originalVerifiedAt,
            token_version: { increment: 1 },
          }),
        }),
      );
      expect(eventsService.disconnectUser).toHaveBeenCalledWith('user-1');

      // Double-use race rejected
      prisma.passwordReset.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(
        service.resetPassword({ token: rawToken, password: 'newpassword123' }),
      ).rejects.toThrow(BadRequestException);

      // Inactive account rejected
      prisma.passwordReset.findUnique.mockResolvedValueOnce({
        id: 'rst-2',
        user_id: 'user-1',
        consumed_at: null,
        expires_at: new Date(Date.now() + 60_000),
        user: { id_user: 'user-1', is_active: false, email_verified_at: originalVerifiedAt },
      });
      await expect(
        service.resetPassword({ token: rawToken, password: 'newpassword123' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('verifies and accepts valid admin invite atomically, revoking prior sessions and blocking double-accept or active admin overwrite', async () => {
      const rawToken = 'b'.repeat(32);
      const adminUser = {
        ...baseUser,
        id_user: 'admin-2',
        email: 'newadmin@gmail.com',
        role: 'admin',
        email_verified_at: null,
        password_hash: null,
      };
      prisma.adminInvite.findUnique.mockResolvedValue({
        id: 'inv-1',
        user_id: 'admin-2',
        accepted_at: null,
        expires_at: new Date(Date.now() + 60_000),
        user: adminUser,
      });

      const verified = await service.verifyInviteToken(rawToken);
      expect(verified.valid).toBe(true);

      prisma.adminInvite.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.user.findUnique.mockResolvedValueOnce(adminUser);
      prisma.authSession.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.user.update.mockResolvedValueOnce({ ...adminUser, email_verified_at: new Date() });
      prisma.authSession.create.mockResolvedValueOnce({ id: 'sess-3' });

      const accepted = await service.acceptInvite({ token: rawToken, password: 'adminpassword123' });
      expect(accepted.user.role).toBe('admin');
      expect(accepted.accessToken).toBeTruthy();
      expect(prisma.authSession.updateMany).toHaveBeenCalledWith({
        where: { user_id: 'admin-2', revoked_at: null },
        data: { revoked_at: expect.any(Date) },
      });
      expect(eventsService.disconnectUser).toHaveBeenCalledWith('admin-2');

      // Already-verified admin with password cannot be overwritten by stale invite
      prisma.adminInvite.findUnique.mockResolvedValueOnce({
        id: 'inv-stale',
        user_id: 'admin-2',
        accepted_at: null,
        expires_at: new Date(Date.now() + 60_000),
        user: { ...adminUser, email_verified_at: new Date(), password_hash: 'existing-hash' },
      });
      await expect(
        service.acceptInvite({ token: rawToken, password: 'attackerpassword123' }),
      ).rejects.toThrow(ForbiddenException);

      // Double-accept race fails cleanly
      prisma.adminInvite.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(
        service.acceptInvite({ token: rawToken, password: 'adminpassword123' }),
      ).rejects.toThrow(BadRequestException);

      // Role demoted inside transaction fails cleanly
      prisma.adminInvite.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.user.findUnique.mockResolvedValueOnce({ ...adminUser, role: 'user' });
      await expect(
        service.acceptInvite({ token: rawToken, password: 'adminpassword123' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Auth DTO validation', () => {
    it('trims RegisterDto.nama_user and rejects whitespace-only values, and requires ChangePasswordDto.currentPassword', async () => {
      const regDto = plainToInstance(RegisterDto, {
        nama_user: '   ',
        email: '  budi@gmail.com  ',
        password: 'password123',
      });
      const regErrors = await validate(regDto);
      expect(regErrors.some((e) => e.property === 'nama_user')).toBe(true);
      expect(regDto.email).toBe('budi@gmail.com');

      const cpDto = plainToInstance(ChangePasswordDto, {
        newPassword: 'newpassword123',
      });
      const cpErrors = await validate(cpDto);
      expect(cpErrors.some((e) => e.property === 'currentPassword')).toBe(true);
    });
  });
});
