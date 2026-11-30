import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { DEFAULT_INSIGHT_PERIOD, INSIGHT_PERIODS } from '../period';
import type { InsightPeriod } from '../period';

/** Query strings arrive as text; a whole number becomes a number and anything else is left to fail validation. */
const toInteger = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;

export class PeriodQueryDto {
  @ApiPropertyOptional({
    enum: INSIGHT_PERIODS,
    default: DEFAULT_INSIGHT_PERIOD,
    description: "Length of the period in days, ending today in the user's time zone",
  })
  @IsOptional()
  @Transform(toInteger)
  @IsIn(INSIGHT_PERIODS)
  days?: InsightPeriod;
}

export class HeatmapQueryDto {
  @ApiPropertyOptional({
    minimum: 2000,
    maximum: 2100,
    example: 2026,
    description: 'A calendar year, cut at today. Without it: the 365 days ending today',
  })
  @IsOptional()
  @Transform(toInteger)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;
}
