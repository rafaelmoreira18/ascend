import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import type { HabitKind } from '@ascend/domain';
import { HABIT_KINDS } from '@ascend/domain';
import { ProgressDto } from '../../xp/progress.dto';
import { INSIGHT_PERIODS } from '../period';

/** One calendar day as the overview series and the heatmap show it. */
@ApiSchema({ name: 'InsightsDay' })
export class InsightsDayDto {
  @ApiProperty({ format: 'date', example: '2026-11-30' })
  day: string;

  @ApiProperty({ description: 'Daily habits expected on the day (weekly habits are judged by the week)' })
  scheduled: number;

  @ApiProperty()
  done: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'done / scheduled, 0..1; null when nothing was expected, which is not a zero',
  })
  rate: number | null;

  @ApiProperty({ description: 'XP earned on the day, from every source' })
  xp: number;

  @ApiProperty({ description: 'The day earned the perfect-day bonus' })
  perfect: boolean;
}

@ApiSchema({ name: 'InsightsCompletion' })
export class InsightsCompletionDto {
  @ApiProperty({ type: Number, nullable: true, description: 'done / scheduled over the period, 0..1' })
  rate: number | null;

  @ApiProperty({ description: 'Habit-days expected and settled in the period' })
  scheduled: number;

  @ApiProperty()
  done: number;

  @ApiProperty({ type: Number, nullable: true, description: 'Rate of the period of the same length before' })
  previousRate: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'rate - previousRate; null when either period had nothing expected',
  })
  change: number | null;
}

@ApiSchema({ name: 'InsightsDayStreak' })
export class InsightsDayStreakDto {
  @ApiProperty({ description: 'Consecutive perfect days as of today' })
  current: number;

  @ApiProperty({ description: 'Longest run of perfect days in the last two years' })
  best: number;
}

@ApiSchema({ name: 'InsightsCount' })
export class InsightsCountDto {
  @ApiProperty()
  count: number;

  @ApiProperty({ description: 'The same count over the period before' })
  previous: number;
}

@ApiSchema({ name: 'InsightsXp' })
export class InsightsXpDto {
  @ApiProperty({ description: 'XP earned in the period' })
  total: number;

  @ApiProperty({ description: 'XP earned in the period before' })
  previous: number;

  @ApiProperty({ description: 'total / days, rounded' })
  dailyAverage: number;
}

@ApiSchema({ name: 'InsightsHabitRate' })
export class InsightsHabitRateDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ example: 'droplet' })
  icon: string;

  @ApiProperty({ enum: HABIT_KINDS, enumName: 'HabitKind' })
  kind: HabitKind;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  lifeAreaId: string | null;

  @ApiProperty({
    enum: ['days', 'weeks'],
    description: 'What scheduled and done count: weekly habits count ISO weeks',
  })
  unit: 'days' | 'weeks';

  @ApiProperty()
  scheduled: number;

  @ApiProperty()
  done: number;

  @ApiProperty({ type: Number, nullable: true, description: 'null when nothing was expected in the period' })
  rate: number | null;
}

@ApiSchema({ name: 'InsightsWeekday' })
export class InsightsWeekdayDto {
  @ApiProperty({ minimum: 0, maximum: 6, description: '0 = Sunday' })
  weekday: number;

  @ApiProperty()
  scheduled: number;

  @ApiProperty()
  done: number;

  @ApiProperty({ type: Number, nullable: true })
  rate: number | null;
}

@ApiSchema({ name: 'InsightsOverview' })
export class InsightsOverviewDto {
  @ApiProperty({ enum: INSIGHT_PERIODS })
  days: number;

  @ApiProperty({ format: 'date' })
  from: string;

  @ApiProperty({ format: 'date', description: "Today in the user's time zone" })
  to: string;

  @ApiProperty({ type: InsightsCompletionDto })
  completion: InsightsCompletionDto;

  @ApiProperty({ type: InsightsDayStreakDto })
  streak: InsightsDayStreakDto;

  @ApiProperty({ type: InsightsCountDto })
  perfectDays: InsightsCountDto;

  @ApiProperty({ type: InsightsXpDto })
  xp: InsightsXpDto;

  @ApiProperty({ type: ProgressDto, description: 'Level progress as of now' })
  progress: ProgressDto;

  @ApiProperty({ type: [InsightsDayDto], description: 'Every day of the period, oldest first' })
  series: InsightsDayDto[];

  @ApiProperty({
    type: [InsightsHabitRateDto],
    description: 'Habits from the best rate to the weakest; habits with nothing expected come last',
  })
  habits: InsightsHabitRateDto[];

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'Habit with the best rate' })
  bestHabitId: string | null;

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Habit with the lowest rate; null when fewer than two habits were judged',
  })
  weakestHabitId: string | null;

  @ApiProperty({ type: [InsightsWeekdayDto], description: 'Seven entries, Sunday first' })
  weekdays: InsightsWeekdayDto[];

  @ApiProperty({
    type: Number,
    nullable: true,
    minimum: 0,
    maximum: 6,
    description: 'Weekday with the best rate',
  })
  bestWeekday: number | null;
}
