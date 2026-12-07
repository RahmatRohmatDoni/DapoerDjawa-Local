import { IsInt, IsUUID, Max, Min } from 'class-validator';

export class AddCartItemDto {
  @IsUUID('4')
  variant_id!: string;

  @IsInt()
  @Min(1)
  @Max(999)
  qty!: number;
}

export class UpdateCartItemDto {
  @IsInt()
  @Min(1)
  @Max(999)
  qty!: number;
}
