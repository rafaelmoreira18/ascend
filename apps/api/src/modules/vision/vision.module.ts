import { Module } from '@nestjs/common';
import { DemoModule } from '../demo/demo.module';
import { StorageModule } from '../storage/storage.module';
import { VisionDemoStep } from './demo/vision.step';
import { FilesService } from './files.service';
import { StorageSweepService } from './storage-sweep.service';
import { VisionItemsService } from './vision-items.service';
import { FilesController, VisionItemsController } from './vision.controller';
import { VisionSql } from './vision.sql';

@Module({
  imports: [StorageModule, DemoModule],
  controllers: [FilesController, VisionItemsController],
  providers: [VisionSql, FilesService, VisionItemsService, StorageSweepService, VisionDemoStep],
  // Goals show their image through `FilesService`; tests and operations call the sweep directly.
  exports: [FilesService, StorageSweepService],
})
export class VisionModule {}
