import { Module } from '@nestjs/common';
import { XpModule } from '../xp/xp.module';
import { DayReconciler } from './day-reconciler.service';
import { HabitLogsService } from './habit-logs.service';
import { HabitReader } from './habit-reader.service';
import { HabitTemplatesController, HabitsController } from './habits.controller';
import { HabitsService } from './habits.service';
import { HabitsSql } from './habits.sql';

@Module({
  imports: [XpModule],
  controllers: [HabitsController, HabitTemplatesController],
  providers: [HabitsSql, HabitReader, DayReconciler, HabitsService, HabitLogsService],
  exports: [HabitsService, HabitReader, HabitLogsService],
})
export class HabitsModule {}
