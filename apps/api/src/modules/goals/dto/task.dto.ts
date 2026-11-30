import { ApiProperty, ApiPropertyOptional, ApiSchema, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { IsDay } from '../../../common/validators';
import { ProgressDto } from '../../xp/progress.dto';

@ApiSchema({ name: 'TaskInput' })
export class TaskInputDto {
  @ApiProperty({ maxLength: 200, example: 'Sign up for the race' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true, example: '2026-12-05' })
  @IsOptional()
  @IsDay()
  dueOn?: string | null;
}

@ApiSchema({ name: 'TaskPatch' })
export class TaskPatchDto extends PartialType(TaskInputDto) {
  @ApiPropertyOptional({
    description: 'New place among the tasks of the goal, from 0; the others shift to make room',
    minimum: 0,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  position?: number;
}

@ApiSchema({ name: 'TaskDoneInput' })
export class TaskDoneInputDto {
  @ApiPropertyOptional({
    format: 'date',
    description:
      "The user's day the task was completed on, which is the day its XP belongs to. Defaults to today; " +
      'accepts seven days back to tomorrow',
    example: '2026-11-30',
  })
  @IsOptional()
  @IsDay()
  day?: string;
}

@ApiSchema({ name: 'Task' })
export class TaskDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  goalId: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  dueOn: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  doneAt: string | null;

  @ApiProperty({ type: String, format: 'date', nullable: true, description: "The user's day it was done on" })
  doneOn: string | null;

  @ApiProperty()
  position: number;
}

/** Answer of done and undone: the task and what the check moved. */
@ApiSchema({ name: 'TaskResult' })
export class TaskResultDto extends TaskDto {
  @ApiProperty({ description: 'XP in the ledger for this task' })
  xpAwarded: number;

  @ApiProperty({ type: ProgressDto })
  progress: ProgressDto;
}
