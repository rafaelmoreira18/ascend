import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { MAX_ACTIVE_AREAS, WHEEL_MAX_SCORE, WHEEL_MIN_SCORE } from '@ascend/domain';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ProgressDto } from '../../xp/progress.dto';

@ApiSchema({ name: 'WheelScore' })
export class WheelScoreDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  lifeAreaId: string;

  @ApiProperty({ minimum: WHEEL_MIN_SCORE, maximum: WHEEL_MAX_SCORE, example: 7 })
  @IsInt()
  @Min(WHEEL_MIN_SCORE)
  @Max(WHEEL_MAX_SCORE)
  score: number;
}

@ApiSchema({ name: 'WheelAssessmentInput' })
export class WheelAssessmentInputDto {
  @ApiProperty({ type: [WheelScoreDto], description: 'One score for every active life area' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ACTIVE_AREAS)
  @ValidateNested({ each: true })
  @Type(() => WheelScoreDto)
  scores: WheelScoreDto[];

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 2000 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

@ApiSchema({ name: 'WheelAssessment' })
export class WheelAssessmentDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'date', example: '2026-11-30' })
  day: string;

  @ApiProperty({ type: String, nullable: true })
  note: string | null;

  @ApiProperty({ type: [WheelScoreDto], description: 'In the order of the wheel' })
  scores: WheelScoreDto[];

  @ApiProperty({ type: Number, nullable: true, description: 'Mean score, one decimal', example: 6.3 })
  average: number | null;

  @ApiProperty({
    type: [String],
    description: 'The two lowest areas that are still active, lowest first: where a goal is suggested',
  })
  lowest: string[];
}

/** Answer of an assessment write: the assessment and what it moved. */
@ApiSchema({ name: 'WheelAssessmentResult' })
export class WheelAssessmentResultDto extends WheelAssessmentDto {
  @ApiProperty({ description: 'XP in the ledger for this assessment' })
  xpAwarded: number;

  @ApiProperty({ type: ProgressDto })
  progress: ProgressDto;
}
