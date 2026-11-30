import { Module } from '@nestjs/common';
import { XpModule } from '../xp/xp.module';
import { InsightsController } from './insights.controller';
import { InsightsService } from './insights.service';
import { InsightsSql } from './insights.sql';

@Module({
  imports: [XpModule],
  controllers: [InsightsController],
  providers: [InsightsSql, InsightsService],
})
export class InsightsModule {}
