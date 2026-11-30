import { Module } from '@nestjs/common';
import { DemoSeeder } from './demo-seeder.service';
import { GoalsDemoStep } from './steps/goals.step';
import { HabitsDemoStep } from './steps/habits.step';
import { MorningDemoStep } from './steps/morning.step';
import { PerfectDaysDemoStep } from './steps/perfect-days.step';
import { WheelDemoStep } from './steps/wheel.step';

/**
 * Exports the seeder so another module can register a step of its own:
 *
 *   @Module({ imports: [DemoModule], providers: [LearnDemoStep] })
 */
@Module({
  providers: [DemoSeeder, GoalsDemoStep, HabitsDemoStep, WheelDemoStep, MorningDemoStep, PerfectDaysDemoStep],
  exports: [DemoSeeder],
})
export class DemoModule {}
