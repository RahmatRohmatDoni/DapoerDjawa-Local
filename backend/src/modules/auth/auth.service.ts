import * as crypto from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { EventsService } from '../../common/events/events.service';
import { MailService } from '../../common/mail/mail.service';
import { AccessTokenClaims } from '../../common/guards/auth.guard';
import {
  AcceptInviteDto,
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResendOtpDto,
  ResetPasswordDto,
  VerifyOtpDto,
} from './dto/auth.dto';

export interface AuthSessionTokens {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    nama_user: string;
    no_hp: string | null;
    alamat: string | null;
    role: string;
    avatar_url: string | null;
  };
}

export interface SessionMeta {
  userAgent?: string;
  ipAddress?: string;
}

const ACCESS_TTL_SECONDS = 15 * 60; // 15 minutes
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_MAX_ATTEMPTS = 5;
const RESET_TTL_MS = 30 * 60 * 1000; // 30 minutes

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
    @Optional() private readonly eventsService?: EventsService,
  ) {}

  private getJwtSecret(): string {
    const secret = this.configService.get<string>('JWT_SECRET');
    if (!secret) {
      throw new InternalServerErrorException('JWT_SECRET belum dikonfigurasi');
    }
    return secret;
  }

  private getPrimaryFrontendUrl(): string {
    const raw = this.configService.get<string>('FRONTEND_URL', 'http://localhost:3000');
    const first = raw.split(',').map((u) => u.trim().replace(/\/+$/, '')).find(Boolean);
    return first || 'http://localhost:3000';
  }

  private getMailDeliveryHint(): string {
    const driver = (this.configService.get<string>('MAIL_DRIVER', 'mailpit') || 'mailpit')
      .trim()
      .toLowerCase();
    if (driver === 'mailpit') {
      return ' (cek Mailpit http://localhost:8025 atau terminal backend)';
    }
    if (driver === 'console') {
      return ' (cek terminal backend)';
    }
    return '';
  }

  private assertAllowedEmailDomain(email: string): void {
    const rawConfig = this.configService.get<string>('AUTH_ALLOWED_EMAIL_DOMAINS', 'gmail.com');
    const raw = (rawConfig ?? '').trim() || 'gmail.com';
    if (raw === '*') return;
    const allowed = raw
      .split(',')
      .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
      .filter(Boolean);
    if (allowed.length === 0) {
      allowed.push('gmail.com');
    }
    const atIndex = email.lastIndexOf('@');
    const domain = atIndex >= 0 ? email.slice(atIndex + 1).toLowerCase() : '';
    if (!allowed.includes(domain)) {
      throw new BadRequestException(
        allowed.length === 1 && allowed[0] === 'gmail.com'
          ? 'Pendaftaran hanya diperbolehkan menggunakan akun @gmail.com'
          : `Domain email harus salah satu dari: ${allowed.join(', ')}`,
      );
    }
  }

  private hashToken(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  private hashOtp(email: string, code: string): string {
    return crypto
      .createHmac('sha256', this.getJwtSecret())
      .update(`${email.toLowerCase()}:${code}`)
      .digest('hex');
  }

  private generateOtpCode(): string {
    const nodeEnv = (this.configService.get<string>('NODE_ENV', process.env.NODE_ENV || '') || '')
      .trim()
      .toLowerCase();
    if (nodeEnv !== 'production') {
      const fixed = (this.configService.get<string>('AUTH_DEV_FIXED_OTP', '') || '').trim();
      if (fixed && /^[0-9]{6}$/.test(fixed)) {
        return fixed;
      }
    }
    return String(crypto.randomInt(100000, 1000000));
  }

  private signAccessToken(user: {
    id_user: string;
    email: string;
    role: string;
    token_version: number;
  }): string {
    const claims: AccessTokenClaims = {
      sub: user.id_user,
      email: user.email,
      role: user.role.trim().toLowerCase(),
      tv: user.token_version,
    };
    return jwt.sign(claims, this.getJwtSecret(), {
      algorithm: 'HS256',
      expiresIn: ACCESS_TTL_SECONDS,
    });
  }

  private async createSessionForUser(
    user: {
      id_user: string;
      email: string;
      nama_user: string;
      no_hp: string | null;
      alamat: string | null;
      role: string;
      avatar_url: string | null;
      token_version: number;
    },
    meta: SessionMeta = {},
  ): Promise<AuthSessionTokens> {
    const rawRefresh = crypto.randomBytes(32).toString('hex');
    const refreshHash = this.hashToken(rawRefresh);
    const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);

    await this.prisma.authSession.create({
      data: {
        user_id: user.id_user,
        refresh_token_hash: refreshHash,
        user_agent: meta.userAgent?.slice(0, 512) ?? null,
        ip_address: meta.ipAddress?.slice(0, 64) ?? null,
        expires_at: expiresAt,
      },
    });

    const accessToken = this.signAccessToken(user);

    return {
      accessToken,
      refreshToken: rawRefresh,
      user: {
        id: user.id_user,
        email: user.email,
        nama_user: user.nama_user,
        no_hp: user.no_hp,
        alamat: user.alamat,
        role: user.role.trim().toLowerCase(),
        avatar_url: user.avatar_url,
      },
    };
  }

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const nama = dto.nama_user.trim();
    this.assertAllowedEmailDomain(email);

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      if (existing.role.trim().toLowerCase() !== 'user') {
        throw new ConflictException(
          existing.email_verified_at
            ? 'Email ini sudah terdaftar sebagai akun admin. Silakan login.'
            : 'Email ini memiliki undangan admin yang tertunda. Silakan gunakan link undangan admin untuk mengaktifkan akun.',
        );
      }
      if (existing.email_verified_at) {
        throw new ConflictException('Email ini sudah terdaftar. Silakan login.');
      }
      if (!existing.is_active) {
        throw new ForbiddenException('Akun Anda tidak aktif.');
      }

      const latestOtp = await this.prisma.otpCode.findFirst({
        where: { email, purpose: 'signup' },
        orderBy: { created_at: 'desc' },
      });
      if (latestOtp && Date.now() - latestOtp.created_at.getTime() < OTP_RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil(
          (OTP_RESEND_COOLDOWN_MS - (Date.now() - latestOtp.created_at.getTime())) / 1000,
        );
        throw new BadRequestException(`Tunggu ${waitSec} detik sebelum meminta kode OTP baru.`);
      }
    }

    const pendingPasswordHash = await bcrypt.hash(dto.password, 10);

    // Akun yang sudah ada tapi belum terverifikasi: jangan langsung menimpa
    // password_hash di tabel user sebelum OTP diverifikasi. Simpan password & nama
    // baru pada record OtpCode sehingga baru diterapkan secara atomik saat pemilik
    // email asli memverifikasi OTP (mencegah pre-hijacking dua arah).
    const user = existing
      ? existing
      : await this.prisma.user.create({
          data: {
            email,
            nama_user: nama,
            role: 'user',
            password_hash: pendingPasswordHash,
            email_verified_at: null,
            is_active: true,
          },
        });

    const code = this.generateOtpCode();
    await this.prisma.otpCode.updateMany({
      where: { email, purpose: 'signup', consumed_at: null },
      data: { consumed_at: new Date() },
    });

    await this.prisma.otpCode.create({
      data: {
        user_id: user.id_user,
        email,
        purpose: 'signup',
        code_hash: this.hashOtp(email, code),
        pending_password_hash: pendingPasswordHash,
        pending_nama_user: nama,
        expires_at: new Date(Date.now() + OTP_TTL_MS),
      },
    });

    await this.mailService.sendOtpEmail(email, nama || user.nama_user, code);

    return {
      success: true,
      message: `Kode OTP 6 digit telah dikirim ke email Anda${this.getMailDeliveryHint()}.`,
      email,
    };
  }

  async verifyOtp(dto: VerifyOtpDto, meta: SessionMeta = {}): Promise<AuthSessionTokens> {
    const email = dto.email.trim().toLowerCase();
    const code = dto.token.trim();

    const otp = await this.prisma.otpCode.findFirst({
      where: {
        email,
        purpose: 'signup',
        consumed_at: null,
      },
      orderBy: { created_at: 'desc' },
    });

    if (!otp) {
      throw new BadRequestException('Kode OTP tidak ditemukan atau sudah digunakan. Silakan kirim ulang kode.');
    }

    if (otp.expires_at.getTime() < Date.now()) {
      throw new BadRequestException('Kode OTP telah kedaluwarsa. Silakan kirim ulang kode baru.');
    }

    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      throw new BadRequestException('Terlalu banyak percobaan salah. Silakan kirim ulang kode OTP baru.');
    }

    const expectedHash = this.hashOtp(email, code);
    const actualBuf = Buffer.from(otp.code_hash, 'utf8');
    const expectedBuf = Buffer.from(expectedHash, 'utf8');
    const matches =
      actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);

    if (!matches) {
      await this.prisma.otpCode.updateMany({
        where: { id: otp.id, consumed_at: null, attempts: { lt: OTP_MAX_ATTEMPTS } },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Kode OTP salah. Periksa kembali kode 6 digit Anda.');
    }

    const now = new Date();
    const user = await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.otpCode.updateMany({
        where: {
          id: otp.id,
          consumed_at: null,
          attempts: { lt: OTP_MAX_ATTEMPTS },
          expires_at: { gt: now },
        },
        data: { consumed_at: now },
      });
      if (consumed.count !== 1) {
        throw new BadRequestException(
          'Kode OTP tidak valid, sudah digunakan, atau telah kedaluwarsa. Silakan kirim ulang kode.',
        );
      }

      const found = await tx.user.findUnique({ where: { email } });
      if (!found) {
        throw new BadRequestException('Akun pengguna tidak ditemukan.');
      }
      if (found.role.trim().toLowerCase() !== 'user') {
        throw new ForbiddenException(
          'Akun admin tidak dapat diverifikasi melalui OTP pendaftaran. Silakan gunakan link undangan admin.',
        );
      }
      if (!found.is_active) {
        throw new ForbiddenException('Akun Anda tidak aktif.');
      }

      return tx.user.update({
        where: { id_user: found.id_user },
        data: {
          email_verified_at: found.email_verified_at ?? now,
          ...(!found.email_verified_at && otp.pending_password_hash
            ? { password_hash: otp.pending_password_hash }
            : {}),
          ...(!found.email_verified_at && otp.pending_nama_user
            ? { nama_user: otp.pending_nama_user }
            : {}),
        },
      });
    });

    return this.createSessionForUser(user, meta);
  }

  async resendOtp(dto: ResendOtpDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new BadRequestException('Email tidak ditemukan. Silakan daftar terlebih dahulu.');
    }
    if (user.role.trim().toLowerCase() !== 'user') {
      throw new ConflictException(
        'Email ini terdaftar sebagai akun admin. Silakan gunakan link undangan admin untuk mengaktifkan akun.',
      );
    }
    if (!user.is_active) {
      throw new ForbiddenException('Akun Anda tidak aktif.');
    }
    if (user.email_verified_at) {
      throw new BadRequestException('Email sudah terverifikasi. Silakan langsung login.');
    }

    const latest = await this.prisma.otpCode.findFirst({
      where: { email, purpose: 'signup' },
      orderBy: { created_at: 'desc' },
    });

    if (latest && Date.now() - latest.created_at.getTime() < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (Date.now() - latest.created_at.getTime())) / 1000);
      throw new BadRequestException(`Tunggu ${waitSec} detik sebelum mengirim ulang OTP.`);
    }

    const code = this.generateOtpCode();
    await this.prisma.otpCode.updateMany({
      where: { email, purpose: 'signup', consumed_at: null },
      data: { consumed_at: new Date() },
    });
    await this.prisma.otpCode.create({
      data: {
        user_id: user.id_user,
        email,
        purpose: 'signup',
        code_hash: this.hashOtp(email, code),
        pending_password_hash: latest?.pending_password_hash ?? null,
        pending_nama_user: latest?.pending_nama_user ?? null,
        expires_at: new Date(Date.now() + OTP_TTL_MS),
      },
    });

    await this.mailService.sendOtpEmail(email, latest?.pending_nama_user || user.nama_user, code);

    return {
      success: true,
      message: 'Kode OTP baru telah dikirim.',
    };
  }

  async login(dto: LoginDto, meta: SessionMeta = {}): Promise<AuthSessionTokens> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user || !user.password_hash) {
      throw new UnauthorizedException('Email atau password salah.');
    }

    const valid = await bcrypt.compare(dto.password, user.password_hash);
    if (!valid) {
      throw new UnauthorizedException('Email atau password salah.');
    }

    if (!user.is_active) {
      throw new ForbiddenException('Akun Anda tidak aktif.');
    }

    if (!user.email_verified_at) {
      throw new ForbiddenException('Email belum diverifikasi. Silakan selesaikan verifikasi OTP terlebih dahulu.');
    }

    return this.createSessionForUser(user, meta);
  }

  async refresh(rawRefreshToken: string | undefined, meta: SessionMeta = {}): Promise<AuthSessionTokens> {
    if (!rawRefreshToken || !rawRefreshToken.trim()) {
      throw new UnauthorizedException('Refresh token tidak ditemukan');
    }

    const tokenHash = this.hashToken(rawRefreshToken.trim());
    const session = await this.prisma.authSession.findUnique({
      where: { refresh_token_hash: tokenHash },
      include: { user: true },
    });

    if (!session || session.revoked_at || session.expires_at.getTime() < Date.now()) {
      throw new UnauthorizedException('Sesi telah berakhir. Silakan login ulang.');
    }

    if (!session.user.is_active || !session.user.email_verified_at) {
      throw new UnauthorizedException('Akun tidak aktif atau belum terverifikasi');
    }

    // Rotate refresh token atomically (interactive transaction prevents double-use race)
    const newRawRefresh = crypto.randomBytes(32).toString('hex');
    const newHash = this.hashToken(newRawRefresh);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + REFRESH_TTL_MS);

    await this.prisma.$transaction(async (tx) => {
      const rev = await tx.authSession.updateMany({
        where: { id: session.id, revoked_at: null },
        data: { revoked_at: now },
      });
      if (rev.count !== 1) {
        throw new UnauthorizedException('Sesi telah berakhir. Silakan login ulang.');
      }
      await tx.authSession.create({
        data: {
          user_id: session.user.id_user,
          refresh_token_hash: newHash,
          user_agent: meta.userAgent?.slice(0, 512) ?? session.user_agent,
          ip_address: meta.ipAddress?.slice(0, 64) ?? session.ip_address,
          expires_at: expiresAt,
        },
      });
    });

    const accessToken = this.signAccessToken(session.user);

    return {
      accessToken,
      refreshToken: newRawRefresh,
      user: {
        id: session.user.id_user,
        email: session.user.email,
        nama_user: session.user.nama_user,
        no_hp: session.user.no_hp,
        alamat: session.user.alamat,
        role: session.user.role.trim().toLowerCase(),
        avatar_url: session.user.avatar_url,
      },
    };
  }

  async logout(rawRefreshToken: string | undefined, rawAccessToken?: string): Promise<void> {
    let targetUserId: string | undefined;

    if (rawRefreshToken && rawRefreshToken.trim()) {
      const tokenHash = this.hashToken(rawRefreshToken.trim());
      try {
        const session = await this.prisma.authSession.findUnique({
          where: { refresh_token_hash: tokenHash },
          select: { user_id: true },
        });
        targetUserId = session?.user_id;

        await this.prisma.authSession.updateMany({
          where: { refresh_token_hash: tokenHash, revoked_at: null },
          data: { revoked_at: new Date() },
        });
      } catch (err) {
        this.logger.warn(`Gagal mencabut sesi saat logout: ${String(err)}`);
      }
    }

    if (!targetUserId && rawAccessToken && rawAccessToken.trim()) {
      try {
        const decoded = jwt.verify(rawAccessToken.trim(), this.getJwtSecret(), {
          algorithms: ['HS256'],
        });
        if (decoded && typeof decoded === 'object' && typeof decoded.sub === 'string') {
          targetUserId = decoded.sub;
        }
      } catch {
        // Ignore expired/invalid access token on logout
      }
    }

    if (targetUserId) {
      this.eventsService?.disconnectUser(targetUserId);
    }
  }

  async getMe(userId: string) {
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
    if (!user) {
      throw new UnauthorizedException('Pengguna tidak ditemukan');
    }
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

  async changePassword(userId: string, dto: ChangePasswordDto, meta: SessionMeta = {}): Promise<AuthSessionTokens> {
    const user = await this.prisma.user.findUnique({ where: { id_user: userId } });
    if (!user) {
      throw new UnauthorizedException('Pengguna tidak ditemukan');
    }

    if (user.password_hash) {
      if (!dto.currentPassword) {
        throw new BadRequestException('Password saat ini wajib diisi');
      }
      const ok = await bcrypt.compare(dto.currentPassword, user.password_hash);
      if (!ok) {
        throw new BadRequestException('Password saat ini tidak sesuai');
      }
    }

    const newHash = await bcrypt.hash(dto.newPassword, 10);
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.authSession.updateMany({
        where: { user_id: userId, revoked_at: null },
        data: { revoked_at: new Date() },
      });
      return tx.user.update({
        where: { id_user: userId },
        data: {
          password_hash: newHash,
          token_version: { increment: 1 },
        },
      });
    });

    this.eventsService?.disconnectUser(userId);

    return this.createSessionForUser(updated, meta);
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (user && user.is_active && user.email_verified_at) {
      const latestReset = await this.prisma.passwordReset.findFirst({
        where: { user_id: user.id_user },
        orderBy: { created_at: 'desc' },
      });
      const withinCooldown =
        latestReset && Date.now() - latestReset.created_at.getTime() < OTP_RESEND_COOLDOWN_MS;

      if (!withinCooldown) {
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = this.hashToken(rawToken);

        await this.prisma.passwordReset.updateMany({
          where: { user_id: user.id_user, consumed_at: null },
          data: { consumed_at: new Date() },
        });

        await this.prisma.passwordReset.create({
          data: {
            user_id: user.id_user,
            token_hash: tokenHash,
            expires_at: new Date(Date.now() + RESET_TTL_MS),
          },
        });

        const resetUrl = `${this.getPrimaryFrontendUrl()}/update-password?token=${rawToken}`;
        await this.mailService.sendPasswordResetEmail(email, user.nama_user, resetUrl);
      }
    }

    return {
      success: true,
      message: `Jika email terdaftar, link reset password telah dikirim${this.getMailDeliveryHint()}.`,
    };
  }

  async verifyResetToken(rawToken: unknown) {
    if (typeof rawToken !== 'string' || rawToken.trim().length < 16) {
      throw new BadRequestException('Token reset password tidak valid');
    }
    const tokenHash = this.hashToken(rawToken.trim());
    const reset = await this.prisma.passwordReset.findUnique({
      where: { token_hash: tokenHash },
      include: { user: { select: { email: true, nama_user: true, is_active: true } } },
    });

    if (!reset || reset.consumed_at || reset.expires_at.getTime() < Date.now() || !reset.user.is_active) {
      throw new BadRequestException('Link reset password tidak valid atau sudah kedaluwarsa');
    }

    return {
      valid: true,
      email: reset.user.email,
      nama_user: reset.user.nama_user,
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hashToken(dto.token.trim());
    const reset = await this.prisma.passwordReset.findUnique({
      where: { token_hash: tokenHash },
      include: { user: { select: { id_user: true, is_active: true, email_verified_at: true } } },
    });

    if (
      !reset ||
      reset.consumed_at ||
      reset.expires_at.getTime() < Date.now() ||
      !reset.user ||
      !reset.user.is_active
    ) {
      throw new BadRequestException('Link reset password tidak valid atau sudah kedaluwarsa');
    }

    const newHash = await bcrypt.hash(dto.password, 10);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordReset.updateMany({
        where: {
          id: reset.id,
          consumed_at: null,
          expires_at: { gt: now },
        },
        data: { consumed_at: now },
      });
      if (consumed.count !== 1) {
        throw new BadRequestException('Link reset password tidak valid atau sudah kedaluwarsa');
      }

      const user = await tx.user.findUnique({
        where: { id_user: reset.user_id },
        select: { id_user: true, is_active: true, email_verified_at: true },
      });
      if (!user || !user.is_active) {
        throw new BadRequestException('Link reset password tidak valid atau sudah kedaluwarsa');
      }

      await tx.authSession.updateMany({
        where: { user_id: reset.user_id, revoked_at: null },
        data: { revoked_at: now },
      });
      await tx.user.update({
        where: { id_user: reset.user_id },
        data: {
          password_hash: newHash,
          email_verified_at: user.email_verified_at ?? now,
          token_version: { increment: 1 },
        },
      });
    });

    this.eventsService?.disconnectUser(reset.user_id);

    return {
      success: true,
      message: 'Password berhasil diperbarui. Silakan login menggunakan password baru Anda.',
    };
  }

  async verifyInviteToken(rawToken: unknown) {
    if (typeof rawToken !== 'string' || rawToken.trim().length < 16) {
      throw new BadRequestException('Token undangan admin tidak valid');
    }
    const tokenHash = this.hashToken(rawToken.trim());
    const invite = await this.prisma.adminInvite.findUnique({
      where: { token_hash: tokenHash },
      include: { user: { select: { id_user: true, email: true, nama_user: true, role: true } } },
    });

    if (!invite || invite.accepted_at || invite.expires_at.getTime() < Date.now()) {
      throw new BadRequestException('Undangan admin tidak valid atau sudah kedaluwarsa');
    }

    if (invite.user.role.trim().toLowerCase() !== 'admin') {
      throw new ForbiddenException('Hak akses undangan admin ini sudah dicabut');
    }

    return {
      valid: true,
      email: invite.user.email,
      nama_user: invite.user.nama_user,
    };
  }

  async acceptInvite(dto: AcceptInviteDto, meta: SessionMeta = {}): Promise<AuthSessionTokens> {
    const tokenHash = this.hashToken(dto.token.trim());
    const invite = await this.prisma.adminInvite.findUnique({
      where: { token_hash: tokenHash },
      include: { user: true },
    });

    if (!invite || invite.accepted_at || invite.expires_at.getTime() < Date.now()) {
      throw new BadRequestException('Undangan admin tidak valid atau sudah kedaluwarsa');
    }

    if (invite.user.role.trim().toLowerCase() !== 'admin') {
      throw new ForbiddenException('Hak akses undangan admin ini sudah dicabut');
    }

    if (invite.user.email_verified_at && invite.user.password_hash) {
      throw new ForbiddenException('Akun admin ini sudah aktif. Undangan tidak lagi berlaku.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const now = new Date();
    const updatedUser = await this.prisma.$transaction(async (tx) => {
      const accepted = await tx.adminInvite.updateMany({
        where: {
          id: invite.id,
          accepted_at: null,
          expires_at: { gt: now },
        },
        data: { accepted_at: now },
      });
      if (accepted.count !== 1) {
        throw new BadRequestException('Undangan admin tidak valid atau sudah kedaluwarsa');
      }

      const freshUser = await tx.user.findUnique({
        where: { id_user: invite.user_id },
      });
      if (!freshUser || freshUser.role.trim().toLowerCase() !== 'admin') {
        throw new ForbiddenException('Hak akses undangan admin ini sudah dicabut');
      }
      if (freshUser.email_verified_at && freshUser.password_hash) {
        throw new ForbiddenException('Akun admin ini sudah aktif. Undangan tidak lagi berlaku.');
      }

      await tx.authSession.updateMany({
        where: { user_id: invite.user_id, revoked_at: null },
        data: { revoked_at: now },
      });

      return tx.user.update({
        where: { id_user: invite.user_id },
        data: {
          password_hash: passwordHash,
          email_verified_at: freshUser.email_verified_at ?? now,
          is_active: true,
          token_version: { increment: 1 },
        },
      });
    });

    this.eventsService?.disconnectUser(invite.user_id);

    return this.createSessionForUser(updatedUser, meta);
  }
}
