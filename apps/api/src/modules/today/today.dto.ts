import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { IsOptional } from 'class-validator';
import { IsDay } from '../../common/validators';
import { HabitDayStateDto, HabitDto } from '../habits/dto/habit.dto';
import { ProgressDto } from '../xp/progress.dto';

export class TodayQueryDto {
  @ApiPropertyOptional({
    format: 'date',
    description:
      "The day to show, in the user's time zone. Defaults to today; accepts seven days back to tomorrow",
    example: '2026-11-30',
  })
  @IsOptional()
  @IsDay()
  day?: string;
}

@ApiSchema({ name: 'TodayHabit' })
export class TodayHabitDto extends HabitDto {
  @ApiProperty({ type: HabitDayStateDto, description: 'How the habit stands on the requested day' })
  today: HabitDayStateDto;
}

@ApiSchema({ name: 'TodayTask' })
export class TodayTaskDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  goalId: string;

  @ApiProperty()
  goalTitle: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  dueOn: string | null;

  @ApiProperty({ description: 'Open and due before the requested day' })
  overdue: boolean;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  doneAt: string | null;
}

@ApiSchema({ name: 'TodayMorning' })
export class TodayMorningDto {
  @ApiProperty({ description: 'The morning session of the day was completed' })
  completed: boolean;
}

@ApiSchema({ name: 'TodaySummary' })
export class TodaySummaryDto {
  @ApiProperty({
    description: 'Habits expected on the day; weekly habits are judged by the week and stay out',
  })
  scheduled: number;

  @ApiProperty()
  done: number;

  @ApiProperty({ description: 'Every scheduled habit is done' })
  perfectDay: boolean;

  @ApiProperty({ description: 'Consecutive perfect days as of today' })
  dayStreak: number;
}

@ApiSchema({ name: 'Today' })
export class TodayDto {
  @ApiProperty({ format: 'date', example: '2026-11-30' })
  day: string;

  @ApiProperty({ type: ProgressDto })
  progress: ProgressDto;

  @ApiProperty({ type: [TodayHabitDto], description: 'Active habits in position order' })
  habits: TodayHabitDto[];

  @ApiProperty({
    type: [TodayTaskDto],
    description: 'Tasks of active goals due on the day, overdue, or done on the day',
  })
  tasks: TodayTaskDto[];

  @ApiProperty({ type: TodayMorningDto })
  morning: TodayMorningDto;

  @ApiProperty({ type: TodaySummaryDto })
  summary: TodaySummaryDto;
}
