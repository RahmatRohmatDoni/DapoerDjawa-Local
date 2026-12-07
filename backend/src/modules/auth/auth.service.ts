import { BadRequestException, ForbiddenException, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';

import { SupabaseService } from '../../config/supabase.config';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(private readonly supabaseService: SupabaseService) {}

  /** Delete a user from auth.users if their email domain is not @gmail.com */
  async rejectOAuthUser(userId: string, email?: string) {
    if (!userId?.trim()) {
      throw new BadRequestException('User ID tidak valid.');
    }
    const normalizedEmail = (email || '').trim().toLowerCase();
    if (!normalizedEmail) {
      throw new BadRequestException('Email akun tidak ditemukan.');
    }
    if (normalizedEmail.endsWith('@gmail.com')) {
      throw new BadRequestException('Akun @gmail.com tidak perlu dihapus.');
    }

    const supabase = this.supabaseService.adminClient;

    const { data: profile, error: profileError } = await supabase
      .from('users')
      .select('role')
      .eq('id_user', userId)
      .maybeSingle();

    if (profileError) {
      this.logger.error(`Failed to check user role before OAuth deletion for ${userId}: ${profileError.message}`);
      throw new InternalServerErrorException('Gagal memverifikasi role akun.');
    }

    const role = profile?.role ? String(profile.role).trim().toLowerCase() : '';
    if (role === 'admin' || role === 'owner') {
      throw new ForbiddenException('Akun admin atau owner tidak dapat dihapus melalui alur ini.');
    }

    const { error } = await supabase.auth.admin.deleteUser(userId);

    if (error) {
      this.logger.error(`Failed to delete rejected OAuth user ${userId}: ${error.message}`);
      throw new BadRequestException('Gagal menghapus akun.');
    }

    this.logger.log(`Rejected OAuth user deleted: ${normalizedEmail} (${userId})`);
    return { success: true, message: 'Akun non-gmail berhasil dihapus.' };
  }
}
