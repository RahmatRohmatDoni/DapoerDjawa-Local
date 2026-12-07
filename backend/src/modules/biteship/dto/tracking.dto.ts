import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class TrackingDto {
  @IsNotEmpty({ message: 'Nomor resi valid wajib diisi' })
  @IsString()
  @MaxLength(100)
  resi!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  courier?: string;
}
