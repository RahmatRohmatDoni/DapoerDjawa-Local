import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import { Request } from 'express';
import * as jwt from 'jsonwebtoken';
import { PrismaService } from '../../prisma/prisma.service';
import { CurrentUserPayload, Role } from '../../types';
import { ROLES_KEY } from '../decorators/roles.decorator';

export const ACCESS_TOKEN_COOKIE = 'dd_access_token';
export const REFRESH_TOKEN_COOKIE = 'dd_refresh_token';

export interface AccessTokenClaims {
  sub: string;
  email: string;
  role: string;
  tv: number;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: CurrentUserPayload }>();

    const token = this.extractToken(request);
    if (!token) {
      throw new UnauthorizedException('Sesi tidak ditemukan. Silakan login terlebih dahulu.');
    }

    const secret = this.configService.get<string>('JWT_SECRET');
    if (!secret) {
      throw new InternalServerErrorException('Konfigurasi autentikasi server belum siap');
    }

    let payload: AccessTokenClaims;
    try {
      const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
      if (!decoded || typeof decoded !== 'object' || typeof decoded.sub !== 'string') {
        throw new UnauthorizedException('Token tidak valid');
      }
      payload = decoded as AccessTokenClaims;
    } catch {
      throw new UnauthorizedException('Token tidak valid atau kedaluwarsa');
    }

    let profile: {
      id_user: string;
      email: string;
      role: string;
      is_active: boolean;
      email_verified_at: Date | null;
      token_version: number;
    } | null;

    try {
      profile = await this.prisma.user.findUnique({
        where: { id_user: payload.sub },
        select: {
          id_user: true,
          email: true,
          role: true,
          is_active: true,
          email_verified_at: true,
          token_version: true,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientInitializationError) {
        throw new ServiceUnavailableException('Layanan database sedang tidak tersedia');
      }
      throw new InternalServerErrorException('Gagal memverifikasi sesi pengguna');
    }

    if (!profile || !profile.is_active) {
      throw new UnauthorizedException('Akun tidak ditemukan atau dinonaktifkan');
    }

    if (!profile.email_verified_at) {
      throw new UnauthorizedException('Email belum diverifikasi');
    }

    if (
      typeof payload.tv !== 'number' ||
      !Number.isInteger(payload.tv) ||
      profile.token_version !== payload.tv
    ) {
      throw new UnauthorizedException('Sesi telah dicabut. Silakan login kembali.');
    }

    const normalizedRole = profile.role.trim().toLowerCase();
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (requiredRoles && requiredRoles.length > 0) {
      const normalizedAllowed = requiredRoles.map((r) => r.toLowerCase());
      if (!normalizedAllowed.includes(normalizedRole)) {
        throw new ForbiddenException('Anda tidak memiliki izin untuk mengakses fitur ini');
      }
    }

    request.user = {
      id: profile.id_user,
      email: profile.email,
      role: normalizedRole,
    };

    return true;
  }

  private extractToken(request: Request): string | null {
    const cookieToken = request.cookies?.[ACCESS_TOKEN_COOKIE];
    if (typeof cookieToken === 'string' && cookieToken.trim().length > 0) {
      return cookieToken.trim();
    }

    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const bearer = authHeader.slice(7).trim();
      return bearer.length > 0 ? bearer : null;
    }

    return null;
  }
}
