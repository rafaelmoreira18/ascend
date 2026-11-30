import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AppConfig } from '../../../config/app-config';
import { Db } from '../../../database/db.service';
import { CatalogService, EPISODES_FRESH_MS } from './catalog.service';
import { CatalogSql } from './catalog.sql';
import { FeedReader, FeedUnavailableError } from './feed-reader';

/** Feeds read per run: with a run every half hour this covers close to a thousand followed shows a day. */
const BATCH = 20;

export interface RefreshResult {
  refreshed: number;
  failed: number;
}

/**
 * Keeps the episodes of followed shows fresh in the background, so opening a show someone follows
 * rarely waits for its publisher. It runs without a user: the catalog has no row level security, and
 * which shows are followed is read from `follower_count` on the catalog row (see migration 0011).
 */
@Injectable()
export class FeedRefreshJob {
  private readonly logger = new Logger('FeedRefresh');
  private running = false;

  constructor(
    private readonly config: AppConfig,
    private readonly db: Db,
    private readonly sql: CatalogSql,
    private readonly catalog: CatalogService,
    private readonly feeds: FeedReader,
  ) {}

  @Cron(CronExpression.EVERY_30_MINUTES)
  async scheduled(): Promise<void> {
    // The e2e suite calls `refreshStale` itself, against fixtures; the clock must not reach the network.
    if (this.config.offline || this.config.env === 'test' || this.running) return;
    this.running = true;
    try {
      const result = await this.refreshStale();
      if (result.refreshed || result.failed) {
        this.logger.log(`Refreshed ${result.refreshed} feeds, ${result.failed} unavailable`);
      }
    } catch (error) {
      this.logger.error(`Feed refresh failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  /** One feed at a time: this is housekeeping, and publishers should barely notice it. */
  async refreshStale(limit = BATCH): Promise<RefreshResult> {
    const shows = await this.db.transaction(null, () =>
      this.sql.staleFollowed(EPISODES_FRESH_MS / 1000, limit),
    );
    const result: RefreshResult = { refreshed: 0, failed: 0 };
    for (const show of shows) {
      try {
        // The download happens outside any transaction: no connection waits on somebody else's server.
        const feed = await this.feeds.read(show.feed_url);
        await this.db.transaction(null, () => this.catalog.store(show.id, feed));
        result.refreshed += 1;
      } catch (error) {
        if (!(error instanceof FeedUnavailableError)) throw error;
        // Stamp it anyway, so a dead feed is tried again after the window instead of on every run.
        await this.db.transaction(null, () => this.sql.markFetched(show.id, null));
        this.logger.warn(`Feed of "${show.title}" unavailable: ${error.reason}`);
        result.failed += 1;
      }
    }
    return result;
  }
}
