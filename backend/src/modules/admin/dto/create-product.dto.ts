import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, MaxLength, Min, ValidateIf } from 'class-validator';

export class CreateProductDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Nama produk wajib diisi.' })
  @MaxLength(150)
  nama_produk!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  deskripsi?: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Ukuran / varian wajib diisi.' })
  @MaxLength(50)
  ukuran!: string;

  @Type(() => Number)
  @IsInt({ message: 'Harga produk harus berupa bilangan bulat.' })
  @Min(1, { message: 'Harga produk minimal Rp1.' })
  price!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0, { message: 'Stok produk tidak boleh negatif.' })
  stok!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Berat kemasan minimal 1 gram.' })
  berat!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0.1, { message: 'Tinggi kemasan harus lebih dari 0.' })
  tinggi!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0.1, { message: 'Diameter kemasan harus lebih dari 0.' })
  diameter!: number;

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
