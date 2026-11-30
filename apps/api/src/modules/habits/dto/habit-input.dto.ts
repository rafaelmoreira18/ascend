import { ApiProperty, ApiPropertyOptional, ApiSchema, PartialType } from '@nestjs/swagger';
import type { HabitKind } from '@ascend/domain';
import { HABIT_KINDS, MAX_HABIT_XP } from '@ascend/domain';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

@ApiSchema({ name: 'HabitInput' })
export class HabitInputDto {
  @ApiProperty({ maxLength: 80, example: 'Drink water' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @ApiPropertyOptional({ maxLength: 280, example: 'Eight glasses spread through the day.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(280)
  detail?: string;

  @ApiProperty({ description: 'Name of an icon of the curated set', example: 'droplet' })
  @IsString()
  @Matches(/^[a-z0-9-]{1,40}$/)
  icon: string;

  @ApiProperty({ enum: HABIT_KINDS, enumName: 'HabitKind' })
  @IsIn(HABIT_KINDS)
  kind: HabitKind;

  @ApiPropertyOptional({
    description:
      'A count, minutes, or times per week. Ignored for build and quit (always 1). Defaults: count 1, timed 10, weekly 3',
    minimum: 1,
    example: 8,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  target?: number;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 20, example: 'glasses' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  unit?: string | null;

  @ApiPropertyOptional({
    description: 'Days the habit is expected on, 0 = Sunday. All seven by default',
    type: [Number],
    example: [1, 2, 3, 4, 5],
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  weekdays?: number[];

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  lifeAreaId?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  goalId?: string | null;

  @ApiPropertyOptional({
    description: 'XP for a day (or week) done. Defaults by kind',
    minimum: 0,
    maximum: MAX_HABIT_XP,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_HABIT_XP)
  xp?: number;
}

@ApiSchema({ name: 'HabitPatch' })
export class HabitPatchDto extends PartialType(HabitInputDto) {}
