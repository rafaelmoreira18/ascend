import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { MAX_CAPTION_LENGTH, MAX_VISION_ITEMS } from '../vision.rules';
import { ImageFileDto } from './file.dto';

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

@ApiSchema({ name: 'VisionItemInput' })
export class VisionItemInputDto {
  @ApiProperty({ format: 'uuid', description: 'A confirmed file of the user that is not on the board yet' })
  @IsUUID()
  fileId: string;

  @ApiPropertyOptional({ maxLength: MAX_CAPTION_LENGTH, example: 'Crossing the finish line' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MAX_CAPTION_LENGTH)
  caption?: string;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'The goal this image stands for',
  })
  @IsOptional()
  @IsUUID()
  goalId?: string | null;
}

@ApiSchema({ name: 'VisionItemPatch' })
export class VisionItemPatchDto {
  @ApiPropertyOptional({ maxLength: MAX_CAPTION_LENGTH })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(MAX_CAPTION_LENGTH)
  caption?: string;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: '`null` unlinks the goal',
  })
  @IsOptional()
  @IsUUID()
  goalId?: string | null;
}

@ApiSchema({ name: 'VisionOrderInput' })
export class VisionOrderInputDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    description: 'Every item of the board, in the order it should have',
  })
  @IsArray()
  @ArrayMaxSize(MAX_VISION_ITEMS)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  ids: string[];
}

export class ListVisionItemsQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Only the images linked to this goal' })
  @IsOptional()
  @IsUUID()
  goalId?: string;
}

@ApiSchema({ name: 'VisionItem' })
export class VisionItemDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ description: 'Empty when the image has no caption' })
  caption: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  goalId: string | null;

  @ApiProperty({ description: 'Order on the board, starting at 0' })
  position: number;

  @ApiProperty({ type: ImageFileDto })
  image: ImageFileDto;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}
