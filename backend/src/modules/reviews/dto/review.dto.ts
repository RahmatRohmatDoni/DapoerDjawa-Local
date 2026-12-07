import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateReviewDto {
  @IsOptional()
  @IsUUID('4')
  varian_id?: string;

  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3, { message: 'Ulasan minimal 3 karakter' })
  @MaxLength(1000, { message: 'Ulasan maksimal 1000 karakter' })
  comment!: string;
}

export class ReplyReviewDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1, { message: 'Balasan tidak boleh kosong' })
  @MaxLength(1000, { message: 'Balasan maksimal 1000 karakter' })
  reply!: string;
}
