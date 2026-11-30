import { Module } from '@nestjs/common';
import { DemoModule } from '../demo/demo.module';
import { HabitsModule } from '../habits/habits.module';
import { XpModule } from '../xp/xp.module';
import { CatalogService } from './catalog/catalog.service';
import { CatalogSql } from './catalog/catalog.sql';
import { FeedReader } from './catalog/feed-reader';
import { FeedRefreshJob } from './catalog/feed-refresh.job';
import { ItunesDirectory } from './catalog/itunes.directory';
import { LearnDemoStep } from './demo/learn.demo-step';
import { LearnHabitFeeder } from './learn-habit.feeder';
import { LibraryService } from './library.service';
import { ListeningSql } from './listening.sql';
import { NodeOutboundHttp } from './outbound/node-outbound-http';
import { OutboundHttp } from './outbound/outbound-http';
import { PodcastsController } from './podcasts.controller';
import { ProgressService } from './progress.service';

@Module({
  imports: [HabitsModule, XpModule, DemoModule],
  controllers: [PodcastsController],
  providers: [
    // The port to the outside world. The e2e suite overrides it with recorded fixtures.
    { provide: OutboundHttp, useFactory: () => new NodeOutboundHttp() },
    ItunesDirectory,
    FeedReader,
    CatalogSql,
    CatalogService,
    FeedRefreshJob,
    ListeningSql,
    LibraryService,
    LearnHabitFeeder,
    ProgressService,
    LearnDemoStep,
  ],
})
export class LearnModule {}
