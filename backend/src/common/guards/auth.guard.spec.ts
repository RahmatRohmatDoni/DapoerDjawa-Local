import {
  ForbiddenException,
  InternalServerErrorException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import * as jwt from 'jsonwebtoken';

import { ACCESS_TOKEN_COOKIE, AuthGuard } from './auth.guard';

describe('AuthGuard', () => {
  const JWT_SECRET = 'test-local-jwt-secret-key-at-least-32-chars';
  let guard: AuthGuard;
  let prisma: { user: { findUnique: jest.Mock } };
  let configService: { get: jest.Mock };
  let reflector: Reflector;

  const baseProfile = {
    id_user: 'user-1',
    email: 'lo@gmail.com',
    role: 'user',
    is_active: true,
    email_verified_at: new Date('2026-01-01T00:00:00Z'),
    token_version: 0,
  };

  const signToken = (claims: Record<string, unknown> = {}) =>
    jwt.sign(
      {
        sub: 'user-1',
        email: 'lo@gmail.com',
        role: 'user',
        tv: 0,
        ...claims,
      },
      JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '15m' },
    );

  const makeCtx = (opts: { authHeader?: unknown; cookieToken?: string } = {}) => {
    const request: Record<string, unknown> = {
      headers: opts.authHeader !== undefined ? { authorization: opts.authHeader } : {},
      cookies: opts.cookieToken ? { [ACCESS_TOKEN_COOKIE]: opts.cookieToken } : {},
    };
    return {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => ({}),
      getClass: () => ({}),
      _request: request,
    } as any;
  };

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(baseProfile),
      },
    };
    configService = {
      get: jest.fn((key: string) => (key === 'JWT_SECRET' ? JWT_SECRET : undefined)),
    };
    reflector = new Reflector();
    guard = new AuthGuard(prisma as any, configService as unknown as ConfigService, reflector);
  });

  it('allows request with valid HttpOnly cookie token and attaches user to request', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const ctx = makeCtx({ cookieToken: signToken() });

    const allowed = await guard.canActivate(ctx);

    expect(allowed).toBe(true);
    expect(ctx._request.user).toEqual({
      id: 'user-1',
      email: 'lo@gmail.com',
      role: 'user',
    });
  });

  it('allows request with valid Bearer header fallback', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const ctx = makeCtx({ authHeader: `Bearer ${signToken()}` });

    const allowed = await guard.canActivate(ctx);

    expect(allowed).toBe(true);
    expect(ctx._request.user).toEqual({
      id: 'user-1',
      email: 'lo@gmail.com',
      role: 'user',
    });
  });

  it('throws UnauthorizedException when neither cookie nor authorization header is provided', async () => {
    await expect(guard.canActivate(makeCtx())).rejects.toThrow(UnauthorizedException);
  });

  it('throws UnauthorizedException for non-Bearer or empty Bearer header', async () => {
    await expect(guard.canActivate(makeCtx({ authHeader: 'Basic abc123' }))).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(guard.canActivate(makeCtx({ authHeader: 'Bearer    ' }))).rejects.toThrow(
      UnauthorizedException,
    );
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('throws InternalServerErrorException when JWT_SECRET is missing', async () => {
    configService.get.mockReturnValue(undefined);
    const ctx = makeCtx({ cookieToken: signToken() });

    await expect(guard.canActivate(ctx)).rejects.toThrow(InternalServerErrorException);
  });

  it('throws UnauthorizedException when JWT signature is invalid or token has no sub', async () => {
    const badSig = jwt.sign({ sub: 'user-1' }, 'wrong-secret', { algorithm: 'HS256' });
    await expect(guard.canActivate(makeCtx({ cookieToken: badSig }))).rejects.toThrow(
      UnauthorizedException,
    );

    const noSub = jwt.sign({ email: 'a@gmail.com' }, JWT_SECRET, { algorithm: 'HS256' });
    await expect(guard.canActivate(makeCtx({ cookieToken: noSub }))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('throws InternalServerErrorException (fail-closed) when Prisma lookup throws unknown error', async () => {
    prisma.user.findUnique.mockRejectedValue(new Error('unexpected db failure'));
    const ctx = makeCtx({ cookieToken: signToken() });

    await expect(guard.canActivate(ctx)).rejects.toThrow(InternalServerErrorException);
  });

  it('throws ServiceUnavailableException when Prisma raises PrismaClientInitializationError', async () => {
    prisma.user.findUnique.mockRejectedValue(
      new Prisma.PrismaClientInitializationError('Can not reach database server', '6.19.0', 'P1001'),
    );
    const ctx = makeCtx({ cookieToken: signToken() });

    await expect(guard.canActivate(ctx)).rejects.toThrow(ServiceUnavailableException);
  });

  it('fails closed when tv claim is missing, non-numeric, or non-integer', async () => {
    const missingTv = jwt.sign(
      { sub: 'user-1', email: 'lo@gmail.com', role: 'user' },
      JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '15m' },
    );
    await expect(guard.canActivate(makeCtx({ cookieToken: missingTv }))).rejects.toThrow(
      UnauthorizedException,
    );

    const stringTv = signToken({ tv: '0' });
    await expect(guard.canActivate(makeCtx({ cookieToken: stringTv }))).rejects.toThrow(
      UnauthorizedException,
    );

    const floatTv = signToken({ tv: 0.5 });
    await expect(guard.canActivate(makeCtx({ cookieToken: floatTv }))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('throws UnauthorizedException when user is missing, inactive, unverified, or token_version revoked', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(guard.canActivate(makeCtx({ cookieToken: signToken() }))).rejects.toThrow(
      UnauthorizedException,
    );

    prisma.user.findUnique.mockResolvedValueOnce({ ...baseProfile, is_active: false });
    await expect(guard.canActivate(makeCtx({ cookieToken: signToken() }))).rejects.toThrow(
      UnauthorizedException,
    );

    prisma.user.findUnique.mockResolvedValueOnce({ ...baseProfile, email_verified_at: null });
    await expect(guard.canActivate(makeCtx({ cookieToken: signToken() }))).rejects.toThrow(
      UnauthorizedException,
    );

    prisma.user.findUnique.mockResolvedValueOnce({ ...baseProfile, token_version: 2 });
    await expect(guard.canActivate(makeCtx({ cookieToken: signToken({ tv: 0 }) }))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('throws ForbiddenException when role does not satisfy @Roles metadata', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['admin', 'owner']);
    const ctx = makeCtx({ cookieToken: signToken() });

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('allows user whose normalized role matches @Roles metadata (case-insensitive)', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...baseProfile, role: ' ADMIN ' });
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['admin', 'owner']);
    const ctx = makeCtx({ cookieToken: signToken({ role: 'admin' }) });

    const allowed = await guard.canActivate(ctx);

    expect(allowed).toBe(true);
    expect(ctx._request.user).toEqual(expect.objectContaining({ role: 'admin' }));
  });
});
