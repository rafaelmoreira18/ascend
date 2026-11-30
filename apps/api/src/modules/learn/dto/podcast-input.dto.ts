import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import type { Day } from '@ascend/domain';
import { MAX_LISTENED_PER_REPORT_SECONDS } from '@ascend/domain';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsDay } from '../../../common/validators';
import { TOPIC_KEYS } from '../topics';

export const MAX_QUEUE = 100;
/** Two days: longer than any episode, short enough to refuse nonsense. */
const MAX_POSITION_SECONDS = 172_800;

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class PodcastSearchQueryDto {
  @ApiPropertyOptional({ description: 'Words to look for; at least 2 characters', maxLength: 80 })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional({
    enum: TOPIC_KEYS,
    description:
      'A topic. Alone it lists the most listened shows of the topic; with `q` it filters the search',
  })
  @IsOptional()
  @IsIn(TOPIC_KEYS)
  genre?: string;
}

export class ShowPageQueryDto {
  @ApiPropertyOptional({ description: '`nextCursor` of the previous page' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;
}

@ApiSchema({ name: 'QueueInput' })
export class QueueInputDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    maxItems: MAX_QUEUE,
    description: 'The whole queue, in the order it should play. An empty list clears it',
  })
  @IsArray()
  @ArrayMaxSize(MAX_QUEUE)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  episodeIds: string[];
}

@ApiSchema({ name: 'ListeningProgressInput' })
export class ProgressInputDto {
  @ApiProperty({ minimum: 0, description: 'Where the playhead is' })
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION_SECONDS)
  positionSeconds: number;

  @ApiProperty({ minimum: 0, description: 'Duration the player measured; 0 while it is unknown' })
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION_SECONDS)
  durationSeconds: number;

  @ApiProperty({
    minimum: 0,
    maximum: MAX_LISTENED_PER_REPORT_SECONDS,
    description:
      'Seconds actually played since the previous report (wall clock, not playhead): it is added to the day. ' +
      'Send an `Idempotency-Key` so a retry does not count twice',
  })
  @IsInt()
  @Min(0)
  @Max(MAX_LISTENED_PER_REPORT_SECONDS)
  listenedSeconds: number;

  @ApiProperty({
    type: String,
    format: 'date',
    example: '2026-11-30',
    description: "The user's day the listening belongs to",
  })
  @IsDay()
  day: Day;
}
