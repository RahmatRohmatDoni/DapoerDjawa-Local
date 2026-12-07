import { IsNotEmpty, IsNumber, IsString, Max, Min, ValidateIf } from 'class-validator';

export class RatesDto {
  @IsNotEmpty({ message: 'Tujuan tidak valid' })
  @IsString()
  destination!: string;

  @ValidateIf((_o, v) => v !== undefined)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(1)
  @Max(100000)
  weight?: number;

  @ValidateIf((_o, v) => v !== undefined)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(1)
  @Max(1000)
  length?: number;

  @ValidateIf((_o, v) => v !== undefined)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(1)
  @Max(1000)
  width?: number;

  @ValidateIf((_o, v) => v !== undefined)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(1)
  @Max(1000)
  height?: number;

  @ValidateIf((_o, v) => v !== undefined)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(999_999_999)
  itemValue?: number;
}
