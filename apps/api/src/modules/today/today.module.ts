import { Module } from '@nestjs/common';
import { HabitsModule } from '../habits/habits.module';
import { XpModule } from '../xp/xp.module';
import { TodayController } from './today.controller';
import { TodayService } from './today.service';

@Module({
  imports: [HabitsModule, XpModule],
  controllers: [TodayController],
  providers: [TodayService],
})
export class TodayModule {}
