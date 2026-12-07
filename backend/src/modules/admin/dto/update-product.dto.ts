import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, MaxLength, Min, ValidateIf } from 'class-validator';

export class UpdateProductDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Nama produk tidak boleh kosong.' })
  @MaxLength(150)
  nama_produk?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  deskripsi?: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Ukuran / varian tidak boleh kosong.' })
  @MaxLength(50)
  ukuran?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Harga produk harus berupa bilangan bulat.' })
  @Min(1, { message: 'Harga produk minimal Rp1.' })
  price?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0, { message: 'Stok produk tidak boleh negatif.' })
  stok?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Berat kemasan minimal 1 gram.' })
  berat?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.1, { message: 'Tinggi kemasan harus lebih dari 0.' })
  tinggi?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.1, { message: 'Diameter kemasan harus lebih dari 0.' })
  diameter?: number;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString()
  @MaxLength(500)
  @Matches(/^https?:\/\//i, { message: 'URL gambar harus menggunakan protokol http:// atau https://.' })
  img?: string | null;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString()
  @MaxLength(500)
  @Matches(/^https?:\/\//i, { message: 'URL gambar harus menggunakan protokol http:// atau https://.' })
  foto_2?: string | null;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null && v !== undefined && v !== '')
  @IsString()
  @MaxLength(500)
  @Matches(/^https?:\/\//i, { message: 'URL gambar harus menggunakan protokol http:// atau https://.' })
  foto_3?: string | null;
}
