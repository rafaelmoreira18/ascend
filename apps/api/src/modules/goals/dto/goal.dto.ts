import { ApiProperty, ApiPropertyOptional, ApiSchema, PartialType } from '@nestjs/swagger';
import type { GoalStatus, HabitKind } from '@ascend/domain';
import { GOAL_STATUSES, HABIT_KINDS } from '@ascend/domain';
import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { IsDay } from '../../../common/validators';
import { HabitStreakDto } from '../../habits/dto/habit.dto';
import { ProgressDto } from '../../xp/progress.dto';
import { TaskDto } from './task.dto';

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

@ApiSchema({ name: 'GoalInput' })
export class GoalInputDto {
  @ApiProperty({ maxLength: 120, example: 'Run a 10K' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title: string;

  @ApiProperty({
    maxLength: 500,
    description: 'The measurable result: how you will know it is done',
    example: 'Finish a 10 km race in under 60 minutes',
  })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  result: string;

  @ApiProperty({
    maxLength: 1000,
    description: 'Why it matters: what keeps you going when it gets hard',
    example: 'To have the energy to play with my kids without running out of breath',
  })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  purpose: string;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true, example: '2027-03-31' })
  @IsOptional()
  @IsDay()
  targetDate?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  lifeAreaId?: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'An uploaded file of the user, shown as the cover of the goal',
  })
  @IsOptional()
  @IsUUID()
  imageFileId?: string | null;
}

@ApiSchema({ name: 'GoalPatch' })
export class GoalPatchDto extends PartialType(GoalInputDto) {}

export class ListGoalsQueryDto {
  @ApiPropertyOptional({
    enum: GOAL_STATUSES,
    enumName: 'GoalStatus',
    description: 'Every status when absent',
  })
  @IsOptional()
  @IsIn(GOAL_STATUSES)
  status?: GoalStatus;
}

@ApiSchema({ name: 'Goal' })
export class GoalDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  result: string;

  @ApiProperty()
  purpose: string;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  targetDate: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  lifeAreaId: string | null;

  @ApiProperty({ enum: GOAL_STATUSES, enumName: 'GoalStatus' })
  status: GoalStatus;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  achievedAt: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  imageFileId: string | null;

  @ApiProperty()
  position: number;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ example: 7 })
  taskTotal: number;

  @ApiProperty({ example: 4 })
  taskDone: number;

  @ApiProperty({ description: 'taskDone / taskTotal, from 0 to 1; 0 without tasks', example: 0.57 })
  progress: number;

  @ApiProperty({ description: 'Active habits linked to the goal' })
  habitCount: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Completion rate of the linked habits over the last 30 days, from 0 to 1',
    example: 0.82,
  })
  habitRate: number | null;
}

@ApiSchema({ name: 'GoalHabit' })
export class GoalHabitDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ example: 'footprints' })
  icon: string;

  @ApiProperty({ enum: HABIT_KINDS, enumName: 'HabitKind' })
  kind: HabitKind;

  @ApiProperty({ type: HabitStreakDto })
  streak: HabitStreakDto;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Share of the expected check-ins done in the last 30 days; null when none was expected yet',
  })
  completionRate: number | null;
}

@ApiSchema({ name: 'GoalDetail' })
export class GoalDetailDto extends GoalDto {
  @ApiProperty({ type: [TaskDto], description: 'In position order' })
  tasks: TaskDto[];

  @ApiProperty({ type: [GoalHabitDto], description: 'Active habits linked to the goal' })
  habits: GoalHabitDto[];
}

/** Answer of achieve, archive and reopen: the goal and what the transition did to the ledger. */
@ApiSchema({ name: 'GoalResult' })
export class GoalResultDto extends GoalDto {
  @ApiProperty({ description: 'XP in the ledger for having achieved this goal' })
  xpAwarded: number;

  @ApiProperty({ type: ProgressDto })
  account: ProgressDto;
}
