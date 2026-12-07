import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';

export class UpdateBannerDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsNotEmpty({ message: 'Judul banner tidak boleh kosong.' })
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  subtitle?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  promo_code?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  cta_text?: string | null;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsNotEmpty({ message: 'URL gambar banner tidak boleh kosong.' })
  @MaxLength(500)
  @Matches(/^(\/uploads\/|https?:\/\/)/i, { message: 'URL gambar banner harus berupa path /uploads/ atau protokol http(s)://.' })
  image_url?: string;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString()
  @MaxLength(500)
  @Matches(/^(?:\/(?![/\\])[^\x00-\x1f\x7f]*|https?:\/\/[^\x00-\x1f\x7f]+)$/i, { message: 'link_url harus berupa path relatif (/) atau URL http(s)://.' })
  link_url?: string | null;

  @ValidateIf((_o, v) => v !== undefined)
  @IsBoolean()
  is_active?: boolean;

  @ValidateIf((_o, v) => v !== undefined)
  @IsInt({ message: 'sort_order harus berupa bilangan bulat.' })
  @Min(0, { message: 'sort_order tidak boleh negatif.' })
  @Max(100_000, { message: 'sort_order maksimal 100.000.' })
  sort_order?: number;
}
