import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { AREA_COLORS } from '@ascend/domain';
import { INSIGHT_PERIODS } from '../period';

@ApiSchema({ name: 'InsightsAreaEffort' })
export class InsightsAreaEffortDto {
  @ApiProperty({ description: 'Habit check-ins done in the period by habits of the area' })
  habitCompletions: number;

  @ApiProperty({ description: 'Tasks completed in the period on goals of the area' })
  tasksDone: number;

  @ApiProperty({ description: "The area's part of all the effort of the period, 0..1" })
  share: number;
}

@ApiSchema({ name: 'InsightsWheelArea' })
export class InsightsWheelAreaDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'health' })
  key: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ enum: AREA_COLORS })
  color: string;

  @ApiProperty()
  icon: string;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Score in the first assessment that rated the area',
  })
  firstScore: number | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Score in the most recent assessment' })
  latestScore: number | null;

  @ApiProperty({ type: Number, nullable: true, description: 'latestScore - firstScore' })
  change: number | null;

  @ApiProperty({ type: InsightsAreaEffortDto })
  effort: InsightsAreaEffortDto;
}

@ApiSchema({ name: 'InsightsWheelScore' })
export class InsightsWheelScoreDto {
  @ApiProperty({ format: 'uuid' })
  areaId: string;

  @ApiProperty({ minimum: 0, maximum: 10 })
  score: number;

  @ApiProperty({ description: 'Against the first assessment of the area' })
  changeSinceFirst: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Against the assessment before; null on the first',
  })
  changeSincePrevious: number | null;
}

@ApiSchema({ name: 'InsightsWheelAssessment' })
export class InsightsWheelAssessmentDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'date' })
  assessedOn: string;

  @ApiProperty({ description: 'Mean of its scores' })
  average: number;

  @ApiProperty({ type: [InsightsWheelScoreDto], description: 'In the order of `areas`' })
  scores: InsightsWheelScoreDto[];
}

@ApiSchema({ name: 'InsightsWheel' })
export class InsightsWheelDto {
  @ApiProperty({ enum: INSIGHT_PERIODS, description: 'The period the effort is counted over' })
  days: number;

  @ApiProperty({ format: 'date' })
  from: string;

  @ApiProperty({ format: 'date' })
  to: string;

  @ApiProperty({ type: [InsightsWheelAreaDto], description: 'Active life areas in wheel order' })
  areas: InsightsWheelAreaDto[];

  @ApiProperty({ type: [InsightsWheelAssessmentDto], description: 'Oldest first' })
  assessments: InsightsWheelAssessmentDto[];
}
