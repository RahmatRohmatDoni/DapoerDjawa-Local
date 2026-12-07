import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { SupabaseService } from '../../config/supabase.config';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly logger = new Logger(AuthGuard.name);

  constructor(
    private supabase: SupabaseService,
    private reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const request = ctx.switchToHttp().getRequest();
    const authHeader = request.headers['authorization'];
    if (typeof authHeader !== 'string' || !authHeader) {
      throw new UnauthorizedException('Authorization header diperlukan');
    }
    if (!authHeader.toLowerCase().startsWith('bearer ')) {
      throw new UnauthorizedException('Format authorization header tidak valid');
    }
    const token = authHeader.substring(7).trim();
    if (!token) throw new UnauthorizedException('Token tidak valid');

    const { data: { user }, error } = await this.supabase.adminClient.auth.getUser(token);
    if (error || !user) throw new UnauthorizedException('Token tidak valid');

    const { data: profile, error: profileError } = await this.supabase.adminClient
      .from('users')
      .select('role, nama_user, email')
      .eq('id_user', user.id)
      .maybeSingle();

    if (profileError) {
      this.logger.error(`Failed to fetch user profile for ${user.id}: ${profileError.message}`);
      throw new InternalServerErrorException('Gagal memverifikasi profil pengguna');
    }

    const normalizedRole = profile?.role ? String(profile.role).trim().toLowerCase() : undefined;
    request.user = { ...user, role: normalizedRole, nama_user: profile?.nama_user };

    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    const normalizedRequired = requiredRoles?.map((r) => r.toLowerCase());
    if (normalizedRequired?.length && (!normalizedRole || !normalizedRequired.includes(normalizedRole))) {
      throw new ForbiddenException('Akses ditolak — role tidak sesuai');
    }
    return true;
  }
}
