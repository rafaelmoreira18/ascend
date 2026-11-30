import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { IsIn, IsInt, Max, Min } from 'class-validator';
import type { ImageType } from '../image-probe';
import { IMAGE_TYPES } from '../image-probe';
import { MAX_UPLOAD_BYTES } from '../vision.rules';

@ApiSchema({ name: 'UploadSlotInput' })
export class UploadSlotInputDto {
  @ApiProperty({ enum: IMAGE_TYPES, enumName: 'ImageType', description: 'Images only' })
  @IsIn(IMAGE_TYPES)
  contentType: ImageType;

  @ApiProperty({
    description: 'Exact size of the file that will be uploaded; the slot accepts no other size',
    minimum: 1,
    maximum: MAX_UPLOAD_BYTES,
    example: 184_320,
  })
  @IsInt()
  @Min(1)
  @Max(MAX_UPLOAD_BYTES)
  sizeBytes: number;
}

@ApiSchema({ name: 'SignedUpload' })
export class SignedUploadDto {
  @ApiProperty({ description: 'Where to send the file. Absolute (the bucket) or relative to the API origin' })
  url: string;

  @ApiProperty({ enum: ['PUT'] })
  method: 'PUT';

  @ApiProperty({
    description: 'Headers the upload must carry exactly as given',
    type: 'object',
    additionalProperties: { type: 'string' },
    example: { 'Content-Type': 'image/jpeg' },
  })
  headers: Record<string, string>;
}

@ApiSchema({ name: 'UploadSlot' })
export class UploadSlotDto {
  @ApiProperty({ format: 'uuid', description: 'Confirm with it once the upload is done' })
  fileId: string;

  @ApiProperty({ type: SignedUploadDto })
  upload: SignedUploadDto;

  @ApiProperty({ format: 'date-time', description: 'The upload URL stops working at this instant' })
  expiresAt: string;
}

@ApiSchema({ name: 'ImageFile' })
export class ImageFileDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ description: 'Short-lived URL of the image; ask again instead of storing it' })
  url: string;

  @ApiProperty({ enum: IMAGE_TYPES, enumName: 'ImageType' })
  contentType: ImageType;

  @ApiProperty({ example: 1280 })
  width: number;

  @ApiProperty({ example: 960 })
  height: number;

  @ApiProperty({ example: 184_320 })
  sizeBytes: number;
}
