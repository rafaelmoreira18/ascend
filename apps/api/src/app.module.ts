import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppConfig } from './config/app-config';
import { ConfigModule } from './config/config.module';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './modules/auth/auth.module';
import { DemoModule } from './modules/demo/demo.module';
import { GoalsModule } from './modules/goals/goals.module';
import { HabitsModule } from './modules/habits/habits.module';
import { HealthModule } from './modules/health/health.module';
import { InsightsModule } from './modules/insights/insights.module';
import { LearnModule } from './modules/learn/learn.module';
import { LifeModule } from './modules/life/life.module';
import { MorningModule } from './modules/morning/morning.module';
import { TodayModule } from './modules/today/today.module';
import { VisionModule } from './modules/vision/vision.module';
import { XpModule } from './modules/xp/xp.module';
import { IdempotencyInterceptor } from './pipeline/idempotency.interceptor';
import { ProblemFilter } from './pipeline/problem.filter';
import { SessionGuard } from './pipeline/session.guard';
import { throttlerOptions } from './pipeline/throttling';
import { TransactionInterceptor } from './pipeline/transaction.interceptor';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    ScheduleModule.forRoot(),
    ThrottlerModule.forRootAsync({ inject: [AppConfig], useFactory: throttlerOptions }),
    AuthModule,
    HabitsModule,
    XpModule,
    LifeModule,
    GoalsModule,
    TodayModule,
    MorningModule,
    VisionModule,
    InsightsModule,
    LearnModule,
    DemoModule,
    HealthModule,
  ],
  providers: [
    // The request pipeline, in the order a request goes through it (docs/02-architecture.md). Origin
    // verification comes before all of it, as an Express middleware mounted by `configureApp`.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_INTERCEPTOR, useClass: TransactionInterceptor },
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
    { provide: APP_FILTER, useClass: ProblemFilter },
  ],
})
export class AppModule {}
