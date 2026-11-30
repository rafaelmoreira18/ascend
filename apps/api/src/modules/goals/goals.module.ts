import { Module } from '@nestjs/common';
import { HabitsModule } from '../habits/habits.module';
import { XpModule } from '../xp/xp.module';
import { GoalReader } from './goal-reader.service';
import { GoalsController, TasksController } from './goals.controller';
import { GoalsService } from './goals.service';
import { GoalsSql } from './goals.sql';
import { TasksService } from './tasks.service';

@Module({
  imports: [HabitsModule, XpModule],
  controllers: [GoalsController, TasksController],
  providers: [GoalsSql, GoalReader, GoalsService, TasksService],
})
export class GoalsModule {}
