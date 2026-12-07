import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class RegisterDto {
  @Transform(trimString)
  @IsString()
  @MinLength(2, { message: 'Nama lengkap minimal 2 karakter' })
  @MaxLength(100, { message: 'Nama lengkap maksimal 100 karakter' })
  nama_user!: string;

  @Transform(trimString)
  @IsEmail({}, { message: 'Format email tidak valid' })
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(8, { message: 'Password minimal 8 karakter' })
  @MaxLength(128)
  password!: string;
}

export class VerifyOtpDto {
  @Transform(trimString)
  @IsEmail({}, { message: 'Format email tidak valid' })
  email!: string;

  @Transform(trimString)
  @IsString()
  @Length(6, 6, { message: 'Kode OTP harus 6 digit' })
  @Matches(/^[0-9]{6}$/, { message: 'Kode OTP harus berupa 6 angka' })
  token!: string;
}

export class ResendOtpDto {
  @Transform(trimString)
  @IsEmail({}, { message: 'Format email tidak valid' })
  email!: string;
}

export class LoginDto {
  @Transform(trimString)
  @IsEmail({}, { message: 'Format email tidak valid' })
  email!: string;

  @IsString()
  @MinLength(1, { message: 'Password wajib diisi' })
  @MaxLength(128)
  password!: string;
}

export class ForgotPasswordDto {
  @Transform(trimString)
  @IsEmail({}, { message: 'Format email tidak valid' })
  email!: string;
}

export class ResetPasswordDto {
  @Transform(trimString)
  @IsString()
  @MinLength(16, { message: 'Token reset tidak valid' })
  @MaxLength(256)
  token!: string;

  @IsString()
  @MinLength(8, { message: 'Password baru minimal 8 karakter' })
  @MaxLength(128)
  password!: string;
}

export class ChangePasswordDto {
  @IsString({ message: 'Password saat ini wajib diisi' })
  @MinLength(1, { message: 'Password saat ini wajib diisi' })
  @MaxLength(128)
  currentPassword!: string;

  @IsString()
  @MinLength(8, { message: 'Password baru minimal 8 karakter' })
  @MaxLength(128)
  newPassword!: string;
}

export class AcceptInviteDto {
  @Transform(trimString)
  @IsString()
  @MinLength(16, { message: 'Token undangan tidak valid' })
  @MaxLength(256)
  token!: string;

  @IsString()
  @MinLength(8, { message: 'Password minimal 8 karakter' })
  @MaxLength(128)
  password!: string;
}
