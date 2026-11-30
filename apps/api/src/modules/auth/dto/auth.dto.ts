import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import type { Locale, Theme } from '@ascend/domain';
import { LOCALES, THEMES } from '@ascend/domain';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';
import { IsTimeZone } from '../../../common/validators';
import { ProgressDto } from '../../xp/progress.dto';

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

@ApiSchema({ name: 'DemoRequest' })
export class DemoRequestDto {
  @ApiProperty({ description: 'IANA time zone of the visitor', example: 'America/Sao_Paulo' })
  @IsTimeZone()
  timezone: string;

  @ApiProperty({ enum: LOCALES, enumName: 'Locale' })
  @IsIn(LOCALES)
  locale: Locale;
}

@ApiSchema({ name: 'MagicLinkRequest' })
export class MagicLinkRequestDto {
  @ApiProperty({ format: 'email', example: 'ana@example.com' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email: string;
}

@ApiSchema({ name: 'MagicLinkConsumeRequest' })
export class MagicLinkConsumeRequestDto {
  @ApiProperty({ description: 'The token of the link, taken from its `#token=` fragment' })
  @IsString()
  @Length(20, 200)
  token: string;

  @ApiPropertyOptional({
    description: 'Used when the link creates a new account. Defaults to UTC',
    example: 'America/Sao_Paulo',
  })
  @IsOptional()
  @IsTimeZone()
  timezone?: string;

  @ApiPropertyOptional({
    enum: LOCALES,
    enumName: 'Locale',
    description: 'Used when the link creates a new account. Defaults to en',
  })
  @IsOptional()
  @IsIn(LOCALES)
  locale?: Locale;
}

@ApiSchema({ name: 'MeUpdate' })
export class MeUpdateDto {
  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  displayName?: string;

  @ApiPropertyOptional({ enum: LOCALES, enumName: 'Locale' })
  @IsOptional()
  @IsIn(LOCALES)
  locale?: Locale;

  @ApiPropertyOptional({ example: 'America/Sao_Paulo' })
  @IsOptional()
  @IsTimeZone()
  timezone?: string;

  @ApiPropertyOptional({ enum: THEMES, enumName: 'Theme' })
  @IsOptional()
  @IsIn(THEMES)
  theme?: Theme;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  soundEnabled?: boolean;
}

@ApiSchema({ name: 'Me' })
export class MeDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: ['guest', 'member'], enumName: 'UserKind' })
  kind: 'guest' | 'member';

  @ApiProperty({ type: String, format: 'email', nullable: true, description: 'Null for guests' })
  email: string | null;

  @ApiProperty()
  displayName: string;

  @ApiProperty({ enum: LOCALES, enumName: 'Locale' })
  locale: Locale;

  @ApiProperty({ example: 'America/Sao_Paulo' })
  timezone: string;

  @ApiProperty({ enum: THEMES, enumName: 'Theme' })
  theme: Theme;

  @ApiProperty()
  soundEnabled: boolean;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'When a guest account is purged',
  })
  expiresAt: string | null;

  @ApiProperty({ description: 'The user has assessed the Life Wheel at least once' })
  onboarded: boolean;

  @ApiProperty({ type: ProgressDto })
  progress: ProgressDto;
}

@ApiSchema({ name: 'Accepted' })
export class AcceptedDto {}
