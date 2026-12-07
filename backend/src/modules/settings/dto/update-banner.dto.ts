import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, Min, ValidateIf } from 'class-validator';

export class UpdateBannerDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Judul banner tidak boleh kosong.' })
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  subtitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  promo_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  cta_text?: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'URL gambar banner tidak boleh kosong.' })
  @MaxLength(500)
  @Matches(/^https?:\/\//i, { message: 'URL gambar banner harus menggunakan protokol http:// atau https://.' })
  image_url?: string;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString()
  @MaxLength(500)
  @Matches(/^(\/(?!\/)|https?:\/\/)/i, { message: 'link_url harus berupa path relatif (/) atau URL http(s)://.' })
  link_url?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsInt({ message: 'sort_order harus berupa bilangan bulat.' })
  @Min(0, { message: 'sort_order tidak boleh negatif.' })
  sort_order?: number;
}
