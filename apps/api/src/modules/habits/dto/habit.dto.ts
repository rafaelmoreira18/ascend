import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import type { DayStatus, HabitKind, RecentDay, Streak } from '@ascend/domain';
import { HABIT_KINDS } from '@ascend/domain';
import { ProgressDto } from '../../xp/progress.dto';

export const DAY_STATUSES = ['pending', 'done', 'slipped', 'partial'] as const;
export const SYSTEM_KEYS = ['learn', 'morning'] as const;
export type SystemKey = (typeof SYSTEM_KEYS)[number];

@ApiSchema({ name: 'HabitStreak' })
export class HabitStreakDto implements Streak {
  @ApiProperty({ description: 'Run that is alive as of today', example: 12 })
  current: number;

  @ApiProperty({ example: 21 })
  best: number;

  @ApiProperty({ enum: ['days', 'weeks'], description: 'Weekly habits count weeks' })
  unit: 'days' | 'weeks';
}

@ApiSchema({ name: 'HabitRecentDay' })
export class HabitRecentDayDto implements RecentDay {
  @ApiProperty({ format: 'date', example: '2026-11-30' })
  day: string;

  @ApiProperty({
    enum: DAY_STATUSES,
    enumName: 'HabitDayStatus',
    description:
      'What the log says, `pending` without one. For a quit habit a scheduled day that ended without ' +
      'an answer is `done` (held), the rule its streak follows',
  })
  status: DayStatus;

  @ApiProperty({ description: 'The habit is expected on this weekday and had already started' })
  scheduled: boolean;
}

@ApiSchema({ name: 'Habit' })
export class HabitDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ description: 'Empty when the habit has no description' })
  detail: string;

  @ApiProperty({ example: 'droplet' })
  icon: string;

  @ApiProperty({ enum: HABIT_KINDS, enumName: 'HabitKind' })
  kind: HabitKind;

  @ApiProperty({ example: 8 })
  target: number;

  @ApiProperty({ type: String, nullable: true, example: 'glasses' })
  unit: string | null;

  @ApiProperty({ type: [Number], example: [0, 1, 2, 3, 4, 5, 6] })
  weekdays: number[];

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  lifeAreaId: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  goalId: string | null;

  @ApiProperty({ example: 10 })
  xp: number;

  @ApiProperty({
    type: String,
    enum: SYSTEM_KEYS,
    nullable: true,
    description: 'Set on the two habits the product feeds by itself',
  })
  systemKey: SystemKey | null;

  @ApiProperty({ format: 'date', example: '2026-09-01' })
  startedOn: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  archivedAt: string | null;

  @ApiProperty()
  position: number;

  @ApiProperty({ type: HabitStreakDto })
  streak: HabitStreakDto;

  @ApiProperty({
    type: [HabitRecentDayDto],
    description: "The last 14 days in the user's time zone, oldest first, today last",
  })
  recentDays: HabitRecentDayDto[];
}

/** How one habit stands on one day. */
@ApiSchema({ name: 'HabitDayState' })
export class HabitDayStateDto {
  @ApiProperty({ format: 'uuid' })
  habitId: string;

  @ApiProperty({ format: 'date', example: '2026-11-30' })
  day: string;

  @ApiProperty({ description: 'The habit is expected on this weekday and had already started' })
  scheduled: boolean;

  @ApiProperty({ enum: DAY_STATUSES, enumName: 'HabitDayStatus' })
  status: DayStatus;

  @ApiProperty({ description: 'Count or minutes logged; 1 for a check, 0 when pending or slipped' })
  value: number;

  @ApiProperty()
  target: number;

  @ApiPropertyOptional({ description: 'Weekly habits only: checks in the ISO week of the day' })
  weekCount?: number;

  @ApiProperty({
    description: 'XP in the ledger for this habit on this day (for a weekly habit, in this ISO week)',
  })
  xpAwarded: number;
}

/** Answer of a log write: the day, plus everything on screen that the write may have moved. */
@ApiSchema({ name: 'HabitDay' })
export class HabitDayDto extends HabitDayStateDto {
  @ApiProperty({ type: HabitStreakDto })
  streak: HabitStreakDto;

  @ApiProperty({ type: ProgressDto })
  progress: ProgressDto;

  @ApiProperty({ description: 'Every scheduled habit of the day is done' })
  perfectDay: boolean;
}

@ApiSchema({ name: 'HabitTemplate' })
export class HabitTemplateDto {
  @ApiProperty({ example: 'drinkWater' })
  key: string;

  @ApiProperty({ enum: HABIT_KINDS, enumName: 'HabitKind' })
  kind: HabitKind;

  @ApiProperty({ description: 'i18n key of the name', example: 'habitTemplates.drinkWater.name' })
  nameKey: string;

  @ApiProperty({ description: 'i18n key of the description', example: 'habitTemplates.drinkWater.detail' })
  detailKey: string;

  @ApiProperty({ example: 'droplet' })
  icon: string;

  @ApiProperty({ example: 8 })
  target: number;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'English unit; `habitTemplates.<key>.unit` translates it',
  })
  unit: string | null;

  @ApiProperty({ description: 'Key of the default life area it belongs to', example: 'health' })
  areaKey: string;

  @ApiProperty({ example: 10 })
  xp: number;
}
