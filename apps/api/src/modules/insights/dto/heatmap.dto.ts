import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { InsightsDayDto } from './overview.dto';

@ApiSchema({ name: 'InsightsHeatmapTotals' })
export class InsightsHeatmapTotalsDto {
  @ApiProperty({ description: 'Days with at least one habit done' })
  activeDays: number;

  @ApiProperty()
  perfectDays: number;

  @ApiProperty()
  xp: number;
}

@ApiSchema({ name: 'InsightsHeatmap' })
export class InsightsHeatmapDto {
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'The calendar year asked for; null for the last 365 days',
  })
  year: number | null;

  @ApiProperty({ format: 'date' })
  from: string;

  @ApiProperty({ format: 'date', description: 'Never after today' })
  to: string;

  @ApiProperty({ type: [InsightsDayDto], description: 'Every day from `from` to `to`, oldest first' })
  days: InsightsDayDto[];

  @ApiProperty({ type: InsightsHeatmapTotalsDto })
  totals: InsightsHeatmapTotalsDto;

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Earliest day the account has anything on: how far back there is something to look at',
  })
  firstDay: string | null;
}
