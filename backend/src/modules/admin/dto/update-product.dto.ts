import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';

export class UpdateProductDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsNotEmpty({ message: 'Nama produk tidak boleh kosong.' })
  @MaxLength(150)
  nama_produk?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  deskripsi?: string | null;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_o, v) => v !== undefined)
  @IsString()
  @IsNotEmpty({ message: 'Ukuran / varian tidak boleh kosong.' })
  @MaxLength(50)
  ukuran?: string;

  @ValidateIf((_o, v) => v !== undefined)
  @Type(() => Number)
  @IsInt({ message: 'Harga produk harus berupa bilangan bulat.' })
  @Min(1, { message: 'Harga produk minimal Rp1.' })
  @Max(999_999_999, { message: 'Harga produk maksimal Rp999.999.999.' })
  price?: number;

  @ValidateIf((_o, v) => v !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(0, { message: 'Stok produk tidak boleh negatif.' })
  @Max(1_000_000, { message: 'Stok produk maksimal 1.000.000.' })
  stok?: number;

  @ValidateIf((_o, v) => v !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Berat kemasan minimal 1 gram.' })
  @Max(1_000_000, { message: 'Berat kemasan maksimal 1.000.000 gram.' })
  berat?: number;

  @ValidateIf((_o, v) => v !== undefined)
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0.1, { message: 'Tinggi kemasan harus lebih dari 0.' })
  @Max(9999, { message: 'Tinggi kemasan maksimal 9999 cm.' })
  tinggi?: number;

  @ValidateIf((_o, v) => v !== undefined)
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0.1, { message: 'Diameter kemasan harus lebih dari 0.' })
  @Max(9999, { message: 'Diameter kemasan maksimal 9999 cm.' })
  diameter?: number;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString()
  @MaxLength(500)
  @Matches(/^(\/uploads\/|https?:\/\/)/i, { message: 'URL gambar harus berupa path /uploads/ atau protokol http(s)://.' })
  img?: string | null;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString()
  @MaxLength(500)
  @Matches(/^(\/uploads\/|https?:\/\/)/i, { message: 'URL gambar harus berupa path /uploads/ atau protokol http(s)://.' })
  foto_2?: string | null;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString()
  @MaxLength(500)
  @Matches(/^(\/uploads\/|https?:\/\/)/i, { message: 'URL gambar harus berupa path /uploads/ atau protokol http(s)://.' })
  foto_3?: string | null;
}
