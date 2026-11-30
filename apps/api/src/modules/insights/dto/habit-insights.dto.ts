import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import type { HabitKind } from '@ascend/domain';
import { HABIT_KINDS } from '@ascend/domain';
import { HabitStreakDto } from '../../habits/dto/habit.dto';
import { INSIGHT_PERIODS } from '../period';
import { HABIT_DAY_STATES } from '../sql/habit-history.sql';
import type { HabitDayState } from '../sql/habit-history.sql';
import { InsightsWeekdayDto } from './overview.dto';

@ApiSchema({ name: 'InsightsHabitSummary' })
export class InsightsHabitSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  icon: string;

  @ApiProperty({ enum: HABIT_KINDS, enumName: 'HabitKind' })
  kind: HabitKind;

  @ApiProperty()
  target: number;

  @ApiProperty({ type: String, nullable: true })
  unit: string | null;

  @ApiProperty({ type: [Number] })
  weekdays: number[];

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  lifeAreaId: string | null;

  @ApiProperty({ format: 'date' })
  startedOn: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  archivedAt: string | null;
}

@ApiSchema({ name: 'InsightsHabitDay' })
export class InsightsHabitDayDto {
  @ApiProperty({ format: 'date' })
  day: string;

  @ApiProperty({
    enum: HABIT_DAY_STATES,
    enumName: 'InsightsHabitDayState',
    description:
      '`before` the habit started; `off` a day it is not expected (every unchecked day of a weekly habit); ' +
      '`pending` today still open; `missed` a scheduled day that ended without being done',
  })
  state: HabitDayState;

  @ApiProperty({ description: 'Count or minutes logged; 1 for a check' })
  value: number;
}

@ApiSchema({ name: 'InsightsHabitCompletion' })
export class InsightsHabitCompletionDto {
  @ApiProperty({ enum: ['days', 'weeks'] })
  unit: 'days' | 'weeks';

  @ApiProperty()
  scheduled: number;

  @ApiProperty()
  done: number;

  @ApiProperty({ type: Number, nullable: true })
  rate: number | null;
}

@ApiSchema({ name: 'InsightsHabitValues' })
export class InsightsHabitValuesDto {
  @ApiProperty({ description: 'Sum of the values logged in the period' })
  total: number;

  @ApiProperty({ description: 'Days with a value' })
  daysLogged: number;

  @ApiProperty({ description: 'Average of the days with a value' })
  average: number;

  @ApiProperty({ description: 'Highest value of a day' })
  best: number;
}

@ApiSchema({ name: 'InsightsHabit' })
export class InsightsHabitDto {
  @ApiProperty({ type: InsightsHabitSummaryDto })
  habit: InsightsHabitSummaryDto;

  @ApiProperty({ enum: INSIGHT_PERIODS })
  days: number;

  @ApiProperty({ format: 'date' })
  from: string;

  @ApiProperty({ format: 'date' })
  to: string;

  @ApiProperty({ type: HabitStreakDto, description: 'Over the whole life of the habit, as of today' })
  streak: HabitStreakDto;

  @ApiProperty({ type: InsightsHabitCompletionDto })
  completion: InsightsHabitCompletionDto;

  @ApiProperty({ type: [InsightsHabitDayDto], description: 'Every day of the period, oldest first' })
  history: InsightsHabitDayDto[];

  @ApiProperty({ type: [InsightsWeekdayDto], description: 'Seven entries, Sunday first' })
  weekdays: InsightsWeekdayDto[];

  @ApiProperty({
    type: InsightsHabitValuesDto,
    nullable: true,
    description: 'Count and timed habits only; the daily values are in `history`',
  })
  values: InsightsHabitValuesDto | null;
}
