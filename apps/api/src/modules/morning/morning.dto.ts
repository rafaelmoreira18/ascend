import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ProgressDto } from '../xp/progress.dto';

export const MAX_ENTRIES = 3;
export const MAX_ENTRY_LENGTH = 280;
/** A session left open all day is still one session. */
export const MAX_DURATION_SECONDS = 24 * 60 * 60;

/** Trims every line and drops the ones left empty, so "three gratitudes" never stores blanks. */
const lines = ({ value }: { value: unknown }): unknown =>
  Array.isArray(value)
    ? value
        .map((item: unknown) => (typeof item === 'string' ? item.trim() : item))
        .filter((item) => item !== '')
    : value;

@ApiSchema({ name: 'MorningSessionInput' })
export class MorningSessionInputDto {
  @ApiPropertyOptional({
    type: [String],
    maxItems: MAX_ENTRIES,
    description: 'What the user is grateful for today. Replaces the list; blank lines are dropped',
    example: ['A quiet morning', 'My health', 'Work that challenges me'],
  })
  @IsOptional()
  @Transform(lines)
  @IsArray()
  @ArrayMaxSize(MAX_ENTRIES)
  @IsString({ each: true })
  @MaxLength(MAX_ENTRY_LENGTH, { each: true })
  gratitudes?: string[];

  @ApiPropertyOptional({
    type: [String],
    maxItems: MAX_ENTRIES,
    description: 'The three outcomes that would make today a good day. Replaces the list',
  })
  @IsOptional()
  @Transform(lines)
  @IsArray()
  @ArrayMaxSize(MAX_ENTRIES)
  @IsString({ each: true })
  @MaxLength(MAX_ENTRY_LENGTH, { each: true })
  outcomes?: string[];

  @ApiPropertyOptional({
    description: 'Time spent in the session so far',
    minimum: 0,
    maximum: MAX_DURATION_SECONDS,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_DURATION_SECONDS)
  durationSeconds?: number;

  @ApiPropertyOptional({
    description:
      'true finishes the session: it awards the XP and marks the morning habit, once. A finished session ' +
      'stays finished whatever is sent later',
  })
  @IsOptional()
  @IsBoolean()
  completed?: boolean;
}

@ApiSchema({ name: 'MorningSession' })
export class MorningSessionDto {
  @ApiProperty({ format: 'date', example: '2026-11-30' })
  day: string;

  @ApiProperty({ type: [String] })
  gratitudes: string[];

  @ApiProperty({ type: [String] })
  outcomes: string[];

  @ApiProperty({ example: 540 })
  durationSeconds: number;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  completedAt: string | null;

  @ApiProperty({ description: 'XP in the ledger for this session', example: 20 })
  xpAwarded: number;
}

@ApiSchema({ name: 'MorningSessionResult' })
export class MorningSessionResultDto extends MorningSessionDto {
  @ApiProperty({ type: ProgressDto, description: 'XP and level of the user after the write' })
  progress: ProgressDto;
}
