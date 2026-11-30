import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { ProgressDto } from '../../xp/progress.dto';

@ApiSchema({ name: 'LearnHabitUpdate' })
export class LearnHabitUpdateDto {
  @ApiProperty({ format: 'uuid' })
  habitId: string;

  @ApiProperty({ description: 'Minutes in the log of the day', example: 15 })
  minutes: number;

  @ApiProperty({ description: 'Minutes that make the habit done', example: 15 })
  targetMinutes: number;

  @ApiProperty({ description: 'The habit is done on this day' })
  done: boolean;

  @ApiProperty({ description: 'This report is the one that completed it' })
  justCompleted: boolean;

  @ApiProperty({ description: 'XP in the ledger for the habit on this day', example: 15 })
  xpAwarded: number;
}

@ApiSchema({ name: 'ListeningProgress' })
export class ListeningProgressDto {
  @ApiProperty({ format: 'uuid' })
  episodeId: string;

  @ApiProperty()
  positionSeconds: number;

  @ApiProperty()
  durationSeconds: number;

  @ApiProperty({ description: 'The episode is finished; it also left the queue' })
  completed: boolean;

  @ApiProperty({ format: 'date' })
  day: string;

  @ApiProperty({ description: 'Seconds listened on that day, this report included', example: 912 })
  daySeconds: number;

  @ApiProperty({
    type: LearnHabitUpdateDto,
    nullable: true,
    description:
      'Present when this report moved the `learn` habit (a new whole minute of the day). Null otherwise, ' +
      'and when the habit is archived',
  })
  learnHabit: LearnHabitUpdateDto | null;

  @ApiProperty({ type: ProgressDto })
  progress: ProgressDto;
}
