import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { GOAL_PACES } from '../sql/goal-pace.sql';
import type { GoalPace } from '../sql/goal-pace.sql';

@ApiSchema({ name: 'InsightsGoal' })
export class InsightsGoalDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  lifeAreaId: string | null;

  @ApiProperty({ format: 'date', description: "The day the goal was created, in the user's time zone" })
  startedOn: string;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  targetDate: string | null;

  @ApiProperty()
  tasksTotal: number;

  @ApiProperty()
  tasksDone: number;

  @ApiProperty({ description: 'Tasks completed in the last 30 days' })
  tasksDoneRecently: number;

  @ApiProperty({ description: 'tasksDone / tasksTotal, 0..1; 0 without tasks' })
  progress: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Share of the time from start to target date already gone, 0..1; null without a target date',
  })
  elapsed: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Days to the target date; negative once it passed',
  })
  daysLeft: number | null;

  @ApiProperty({
    enum: GOAL_PACES,
    enumName: 'GoalPace',
    description:
      'progress against elapsed: `ahead`, `on_track` (within 10 points) or `behind`; `overdue` past the ' +
      'target date, `open` without one, `unplanned` without tasks, `complete` with every task done',
  })
  pace: GoalPace;

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'When the last task gets done at the average rate since the start',
  })
  projectedOn: string | null;

  @ApiProperty({ description: 'Active habits linked to the goal' })
  habitsLinked: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Completion of the linked habits over the last 30 days, 0..1',
  })
  habitRate: number | null;
}
