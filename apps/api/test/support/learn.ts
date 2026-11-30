import { Test } from '@nestjs/testing';
import fs from 'node:fs';
import path from 'node:path';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { loadEnvFile } from '../../src/config/app-config';
import type { MemoryMailer } from '../../src/modules/mail/drivers';
import { Mailer } from '../../src/modules/mail/mailer';
import type { OutboundRequest, OutboundResponse } from '../../src/modules/learn/outbound/outbound-http';
import { OutboundError, OutboundHttp } from '../../src/modules/learn/outbound/outbound-http';
import type { TestApp } from './app';

const FIXTURES = path.join(__dirname, '../fixtures/podcasts');
const fixture = (name: string) => fs.readFileSync(path.join(FIXTURES, name), 'utf8');

/** Feed URLs exactly as the recorded directory answers give them. */
export const DAILY_STOIC_FEED = 'https://feeds.acast.com/public/shows/6abacdd76ffb28f8d6775e00';
export const MEL_ROBBINS_FEED = 'https://feeds.simplecast.com/UCwaTX1J';

/**
 * The outside world, recorded: one real directory search ("stoic"), one real chart with its lookup
 * (self-improvement) and two real feeds cut to their 25 newest episodes. Anything else is a host that
 * does not answer. The suite never opens a socket to the internet.
 */
export class FixtureHttp extends OutboundHttp {
  /** Every URL the application asked for, in order. */
  readonly requests: string[] = [];
  private readonly down = new Set<string>();
  private readonly bodies = new Map<string, string>([
    [DAILY_STOIC_FEED, fixture('feed-the-daily-stoic.xml')],
    [MEL_ROBBINS_FEED, fixture('feed-the-mel-robbins-podcast.xml')],
  ]);

  /** Makes a URL (or every URL of the directory, with `'directory'`) fail until `restore`. */
  fail(target: string): void {
    this.down.add(target);
  }

  restore(): void {
    this.down.clear();
  }

  serve(url: string, body: string): void {
    this.bodies.set(url, body);
  }

  feed(url: string): string {
    return this.bodies.get(url) as string;
  }

  requestsTo(fragment: string): number {
    return this.requests.filter((url) => url.includes(fragment)).length;
  }

  // The port is asynchronous; the fixtures are not.
  async get(url: string, _request: OutboundRequest): Promise<OutboundResponse> {
    this.requests.push(url);
    const answer = (body: string): OutboundResponse => ({ body, truncated: false, url });
    const parsed = new URL(url);

    if (parsed.hostname === 'itunes.apple.com') {
      if (this.down.has('directory')) throw new OutboundError('timeout');
      if (parsed.pathname === '/search') {
        return answer(
          parsed.searchParams.get('term') === 'stoic'
            ? fixture('itunes-search-stoic.json')
            : '{"resultCount":0,"results":[]}',
        );
      }
      if (parsed.pathname === '/lookup') return answer(fixture('itunes-lookup-self-improvement.json'));
      if (parsed.pathname.includes('/rss/toppodcasts/')) {
        return answer(
          parsed.pathname.includes('/genre=1500/')
            ? fixture('itunes-chart-self-improvement.json')
            : '{"feed":{}}',
        );
      }
    }

    const body = this.bodies.get(url);
    if (body === undefined || this.down.has(url)) throw new OutboundError('network', 'ENOTFOUND');
    return answer(body);
  }
}

export interface LearnTestApp extends TestApp {
  http: FixtureHttp;
}

/** The application of `createTestApp`, with the port to the outside world bound to the fixtures. */
export async function createLearnTestApp(): Promise<LearnTestApp> {
  loadEnvFile();
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: process.env.TEST_DATABASE_URL,
    MAIL_DRIVER: 'memory',
    THROTTLE_GLOBAL_PER_MINUTE: '100000',
    THROTTLE_DEMO_PER_HOUR: '100000',
    THROTTLE_MAGIC_LINK_PER_HOUR: '100000',
  });
  const http = new FixtureHttp();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(OutboundHttp)
    .useValue(http)
    .compile();
  const app = moduleRef.createNestApplication({ logger: ['error'] });
  configureApp(app);
  await app.init();
  return { app, http, mailer: app.get(Mailer) as MemoryMailer, close: () => app.close() };
}

export interface Show {
  id: string;
  itunesId: number;
  title: string;
  author: string;
  artworkUrl: string | null;
  topics: string[];
  description: string;
  followed: boolean;
}

export interface Episode {
  id: string;
  showId: string;
  showTitle: string;
  showArtworkUrl: string | null;
  title: string;
  description: string;
  publishedAt: string | null;
  durationSeconds: number | null;
  audioUrl: string;
  artworkUrl: string | null;
  progress: {
    positionSeconds: number;
    durationSeconds: number;
    completed: boolean;
    updatedAt: string;
  } | null;
  queued: boolean;
}

export interface ShowPage {
  show: Show;
  episodes: Episode[];
  nextCursor: string | null;
  stale: boolean;
}

export interface Listening {
  episodeId: string;
  positionSeconds: number;
  durationSeconds: number;
  completed: boolean;
  day: string;
  daySeconds: number;
  learnHabit: {
    habitId: string;
    minutes: number;
    targetMinutes: number;
    done: boolean;
    justCompleted: boolean;
    xpAwarded: number;
  } | null;
  progress: { xp: number; level: number };
}
