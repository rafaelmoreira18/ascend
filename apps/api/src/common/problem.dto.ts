import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';

/** Body of every error response (`application/problem+json`, RFC 9457). */
@ApiSchema({ name: 'Problem' })
export class ProblemDto {
  @ApiProperty({ example: 'urn:ascend:problem:validation_failed' })
  type: string;

  @ApiProperty({ example: 'Unprocessable Entity' })
  title: string;

  @ApiProperty({ example: 422 })
  status: number;

  @ApiProperty({ description: 'Stable identifier; the web translates by it', example: 'validation_failed' })
  code: string;

  @ApiPropertyOptional({ description: 'Explanation for developers, in English' })
  detail?: string;

  @ApiPropertyOptional({
    description: 'Only with `validation_failed`: property path to the names of the rules it broke',
    type: 'object',
    additionalProperties: { type: 'array', items: { type: 'string' } },
    example: { name: ['isNotEmpty'] },
  })
  fields?: Record<string, string[]>;
}
