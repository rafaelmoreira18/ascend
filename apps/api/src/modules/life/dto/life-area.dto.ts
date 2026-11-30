import { ApiProperty, ApiPropertyOptional, ApiSchema, PartialType } from '@nestjs/swagger';
import type { AreaColor } from '@ascend/domain';
import { AREA_COLORS } from '@ascend/domain';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

@ApiSchema({ name: 'LifeArea' })
export class LifeAreaDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ description: 'Stable slug; the default areas keep theirs when renamed', example: 'health' })
  key: string;

  @ApiProperty({ example: 'Health' })
  name: string;

  @ApiProperty({ enum: AREA_COLORS, enumName: 'AreaColor', description: 'Name of a hue of the palette' })
  color: AreaColor;

  @ApiProperty({ example: 'activity' })
  icon: string;

  @ApiProperty({ description: 'Order around the wheel' })
  position: number;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  archivedAt: string | null;
}

@ApiSchema({ name: 'LifeAreaInput' })
export class LifeAreaInputDto {
  @ApiProperty({ maxLength: 60, example: 'Travel' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name: string;

  @ApiProperty({ enum: AREA_COLORS, enumName: 'AreaColor' })
  @IsIn(AREA_COLORS)
  color: AreaColor;

  @ApiPropertyOptional({ description: 'Name of an icon of the curated set', example: 'compass' })
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]{1,40}$/)
  icon?: string;
}

@ApiSchema({ name: 'LifeAreaPatch' })
export class LifeAreaPatchDto extends PartialType(LifeAreaInputDto) {
  @ApiPropertyOptional({
    description: 'New place among the active areas, from 0; the others shift to make room',
    minimum: 0,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  position?: number;
}

export class ListLifeAreasQueryDto {
  @ApiPropertyOptional({ description: 'Also return archived areas', default: false })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  includeArchived?: boolean;
}
