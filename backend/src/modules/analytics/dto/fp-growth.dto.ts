import { IsNumber, IsOptional, Max, Min } from 'class-validator';

export class GenerateFpGrowthDto {
  @IsOptional()
  @IsNumber()
  @Min(0.01, { message: 'minSupport minimal 0.01 (1%)' })
  @Max(0.5, { message: 'minSupport maksimal 0.5 (50%)' })
  minSupport?: number;

  @IsOptional()
  @IsNumber()
  @Min(0.1, { message: 'minConfidence minimal 0.1 (10%)' })
  @Max(1.0, { message: 'minConfidence maksimal 1.0 (100%)' })
  minConfidence?: number;
}
