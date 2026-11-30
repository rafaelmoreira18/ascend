import { Module } from '@nestjs/common';
import { HabitsModule } from '../habits/habits.module';
import { XpModule } from '../xp/xp.module';
import { MorningController } from './morning.controller';
import { MorningService } from './morning.service';
import { MorningSql } from './morning.sql';

@Module({
  imports: [XpModule, HabitsModule],
  controllers: [MorningController],
  providers: [MorningSql, MorningService],
})
export class MorningModule {}
