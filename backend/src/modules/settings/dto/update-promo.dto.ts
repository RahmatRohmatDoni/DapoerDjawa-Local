import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';

export class UpdatePromoDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsNotEmpty({ message: 'Kode promo tidak boleh kosong' })
  @MinLength(3, { message: 'Kode promo minimal 3 karakter' })
  @MaxLength(50)
  @Matches(/^[A-Z0-9_]+$/, { message: 'Kode promo hanya boleh huruf kapital, angka, dan underscore' })
  code?: string;

  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsIn(['nominal', 'percentage'])
  discount_type?: string;

  @ValidateIf((_o, v) => v !== undefined)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(1, { message: 'Nilai diskon minimal 1' })
  @Max(999_999_999, { message: 'Nilai diskon maksimal Rp999.999.999' })
  discount_value?: number;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(1, { message: 'Maksimal diskon minimal 1' })
  @Max(999_999_999, { message: 'Maksimal diskon maksimal Rp999.999.999' })
  max_discount?: number | null;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(999_999_999, { message: 'Minimum belanja maksimal Rp999.999.999' })
  min_order_value?: number | null;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsInt({ message: 'Batas penggunaan harus berupa bilangan bulat' })
  @Min(1)
  @Max(1_000_000, { message: 'Batas penggunaan maksimal 1.000.000' })
  usage_limit?: number | null;

  @ValidateIf((_o, v) => v !== undefined)
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsDateString({}, { message: 'start_date harus berupa tanggal ISO 8601 yang valid' })
  start_date?: string | null;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsDateString({}, { message: 'end_date harus berupa tanggal ISO 8601 yang valid' })
  end_date?: string | null;
}
