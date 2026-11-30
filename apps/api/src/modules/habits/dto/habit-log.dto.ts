import { ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { MAX_LOG_VALUE } from '@ascend/domain';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export const LOG_INPUT_STATUSES = ['done', 'slipped', 'clear'] as const;

@ApiSchema({ name: 'HabitLogInput' })
export class HabitLogInputDto {
  @ApiPropertyOptional({
    enum: LOG_INPUT_STATUSES,
    description:
      '`done` checks (or holds, for quit), `slipped` is only for quit, `clear` goes back to pending',
  })
  @IsOptional()
  @IsIn(LOG_INPUT_STATUSES)
  status?: (typeof LOG_INPUT_STATUSES)[number];

  @ApiPropertyOptional({
    description: 'Count and timed habits: the total of the day. The server derives partial or done from it',
    minimum: 0,
    maximum: MAX_LOG_VALUE,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_LOG_VALUE)
  value?: number;
}

export class ListHabitsQueryDto {
  @ApiPropertyOptional({ description: 'Also return archived habits', default: false })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  includeArchived?: boolean;
}
