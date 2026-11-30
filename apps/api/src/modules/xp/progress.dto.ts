import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import type { Progress } from '@ascend/domain';

@ApiSchema({ name: 'Progress' })
export class ProgressDto implements Progress {
  @ApiProperty({ description: 'Total XP in the ledger', example: 6200 })
  xp: number;

  @ApiProperty({ example: 5 })
  level: number;

  @ApiProperty({ description: 'English title of the level', example: 'Warrior' })
  title: string;

  @ApiProperty({ description: 'XP earned inside the current level', example: 1200 })
  levelXp: number;

  @ApiProperty({ description: 'XP the current level takes from start to end', example: 2500 })
  levelSize: number;

  @ApiProperty({ description: 'levelXp / levelSize, from 0 to 1', example: 0.48 })
  fraction: number;
}
