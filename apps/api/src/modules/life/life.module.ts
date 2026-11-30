import { Module } from '@nestjs/common';
import { XpModule } from '../xp/xp.module';
import { LifeAreasService } from './life-areas.service';
import { LifeAreasController, WheelAssessmentsController } from './life.controller';
import { LifeSql } from './life.sql';
import { WheelService } from './wheel.service';

@Module({
  imports: [XpModule],
  controllers: [LifeAreasController, WheelAssessmentsController],
  providers: [LifeSql, LifeAreasService, WheelService],
  exports: [LifeAreasService],
})
export class LifeModule {}
