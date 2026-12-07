import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateProfileDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(2, { message: 'Nama minimal 2 karakter' })
  @MaxLength(100)
  nama_user?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(20)
  no_hp?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  alamat?: string;
}

export class CreateAddressDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(50)
  label?: string;

  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  recipient_name!: string;

  @Transform(trimString)
  @IsString()
  @MaxLength(20)
  @Matches(/^(\+62|62|0)[0-9]{8,13}$/, { message: 'Format nomor HP tidak valid' })
  phone!: string;

  @Transform(trimString)
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  street!: string;

  @Transform(trimString)
  @IsString()
  @Matches(/^[0-9]{5}$/, { message: 'Kode pos harus 5 digit angka' })
  postal_code!: string;

  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  destination_id!: string;

  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  destination_label!: string;

  @IsOptional()
  @IsBoolean()
  is_default?: boolean;
}

export class UpdateAddressDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(50)
  label?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  recipient_name?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(20)
  @Matches(/^(\+62|62|0)[0-9]{8,13}$/, { message: 'Format nomor HP tidak valid' })
  phone?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  street?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(/^[0-9]{5}$/, { message: 'Kode pos harus 5 digit angka' })
  postal_code?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  destination_id?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  destination_label?: string;

  @IsOptional()
  @IsBoolean()
  is_default?: boolean;
}
