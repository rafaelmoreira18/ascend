import type { OnModuleInit } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { uuidv7 } from '../../../common/ids';
import { Db } from '../../../database/db.service';
import type { DemoSeedContext, DemoSeedStep } from '../../demo/demo-seed.types';
import { DemoSeeder } from '../../demo/demo-seeder.service';
import { DEMO_SHOWS } from './demo-shows.seed';

/** What the visitor did with an episode: `[show, episode]` are positions in `DEMO_SHOWS`. */
interface Listened {
  at: [show: number, episode: number];
  /** Share of the episode already played; 1 is finished. */
  fraction: number;
  /** Hours before now the episode was last played. */
  hoursAgo: number;
}

/** One episode left in the middle (the "continue listening" card), one barely started, two finished. */
const LISTENED: readonly Listened[] = [
  { at: [1, 0], fraction: 0.46, hoursAgo: 14 },
  { at: [0, 1], fraction: 0.18, hoursAgo: 62 },
  { at: [2, 1], fraction: 1, hoursAgo: 38 },
  { at: [3, 1], fraction: 1, hoursAgo: 110 },
];

/** Waiting in the queue, in this order. */
const QUEUED: ReadonlyArray<[show: number, episode: number]> = [
  [2, 0],
  [3, 0],
  [0, 0],
];

/**
 * Learn in a demo account: four well-known shows of different topics followed, an episode half
 * listened, a short queue, and listening time on the days the `learn` habit was logged, so the tab is
 * alive on first open. The catalog rows are shared: they are written once and left alone afterwards.
 */
@Injectable()
export class LearnDemoStep implements DemoSeedStep, OnModuleInit {
  readonly name = 'learn';
  readonly order = 500;

  constructor(
    private readonly seeder: DemoSeeder,
    private readonly db: Db,
  ) {}

  onModuleInit(): void {
    this.seeder.register(this);
  }

  async run(context: DemoSeedContext): Promise<void> {
    const episodes = await this.ensureCatalog();
    const id = ([show, episode]: readonly [number, number]) => episodes.get(`${show}:${episode}`);

    await this.db.execute(
      `INSERT INTO podcast_follows (user_id, show_id, created_at)
       SELECT app.current_user_id(), s.id, now() - make_interval(days => (x.rank * 9)::int)
       FROM unnest($1::bigint[]) WITH ORDINALITY AS x(itunes_id, rank)
       JOIN podcast_shows s ON s.itunes_id = x.itunes_id`,
      [DEMO_SHOWS.map((show) => show.itunesId)],
    );

    const progress = LISTENED.flatMap((item) => {
      const episodeId = id(item.at);
      const duration = DEMO_SHOWS[item.at[0]]?.episodes[item.at[1]]?.durationSeconds ?? 1800;
      if (!episodeId) return [];
      return [
        {
          episodeId,
          position: Math.round(duration * item.fraction),
          duration,
          completed: item.fraction >= 1,
          hoursAgo: item.hoursAgo,
        },
      ];
    });
    await this.db.execute(
      `INSERT INTO listening_progress (user_id, episode_id, position_seconds, duration_seconds, completed_at,
                                       created_at, updated_at)
       SELECT app.current_user_id(), x."episodeId", x.position, x.duration,
              CASE WHEN x.completed THEN t.at END, t.at, t.at
       FROM jsonb_to_recordset($1::jsonb) AS x(
         "episodeId" uuid, position int, duration int, completed boolean, "hoursAgo" int)
       CROSS JOIN LATERAL (SELECT now() - make_interval(hours => x."hoursAgo") AS at) t`,
      [JSON.stringify(progress)],
    );

    const queue = QUEUED.flatMap((at, position) => {
      const episodeId = id(at);
      return episodeId ? [{ id: uuidv7(), episodeId, position }] : [];
    });
    await this.db.execute(
      `INSERT INTO queue_items (id, user_id, episode_id, position)
       SELECT x.id, app.current_user_id(), x."episodeId", x.position
       FROM jsonb_to_recordset($1::jsonb) AS x(id uuid, "episodeId" uuid, position int)`,
      [JSON.stringify(queue)],
    );

    // The habits step already decided on which days the `learn` habit was done and for how many
    // minutes. The listening time tells the same story: those minutes, plus a few seconds of change.
    const learnHabit = context.refs.get('habit:learn');
    if (learnHabit) {
      await this.db.execute(
        `INSERT INTO listening_days (user_id, day, seconds)
         SELECT app.current_user_id(), l.day, l.value * 60 + (extract(doy FROM l.day)::int * 37) % 60
         FROM habit_logs l
         WHERE l.habit_id = $1 AND l.value > 0`,
        [learnHabit],
      );
    }
  }

  /**
   * Makes sure the demo shows and their episodes are in the shared catalog and returns the episode ids
   * by position in the seed. Rows that exist are not touched: a live refresh knows better than the seed.
   */
  private async ensureCatalog(): Promise<Map<string, string>> {
    const shows = DEMO_SHOWS.map((show) => ({
      id: uuidv7(),
      itunesId: show.itunesId,
      title: show.title,
      author: show.author,
      feedUrl: show.feedUrl,
      artworkUrl: show.artworkUrl,
      topics: show.topics,
      description: show.description,
    }));
    await this.db.execute(
      `INSERT INTO podcast_shows (id, itunes_id, title, author, feed_url, artwork_url, genres, description)
       SELECT x.id, x."itunesId", x.title, x.author, x."feedUrl", x."artworkUrl", x.topics, x.description
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id uuid, "itunesId" bigint, title text, author text, "feedUrl" text, "artworkUrl" text, topics text[],
         description text)
       ORDER BY x."itunesId"
       ON CONFLICT (itunes_id) DO NOTHING`,
      [JSON.stringify(shows)],
    );

    const episodes = DEMO_SHOWS.flatMap((show, showIndex) =>
      show.episodes.map((episode, episodeIndex) => ({
        ...episode,
        id: uuidv7(),
        itunesId: show.itunesId,
        key: `${showIndex}:${episodeIndex}`,
      })),
    );
    await this.db.execute(
      `INSERT INTO podcast_episodes (id, show_id, guid, title, description, published_at, duration_seconds,
                                     audio_url, artwork_url)
       SELECT x.id, s.id, x.guid, x.title, x.description, x."publishedAt", x."durationSeconds", x."audioUrl",
              x."artworkUrl"
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id uuid, "itunesId" bigint, guid text, title text, description text, "publishedAt" timestamptz,
         "durationSeconds" int, "audioUrl" text, "artworkUrl" text)
       JOIN podcast_shows s ON s.itunes_id = x."itunesId"
       ORDER BY x."itunesId", x.guid
       ON CONFLICT (show_id, guid) DO NOTHING`,
      [JSON.stringify(episodes)],
    );

    const rows = await this.db.query<{ key: string; id: string }>(
      `SELECT x.key, e.id
       FROM jsonb_to_recordset($1::jsonb) AS x("itunesId" bigint, guid text, key text)
       JOIN podcast_shows s ON s.itunes_id = x."itunesId"
       JOIN podcast_episodes e ON e.show_id = s.id AND e.guid = x.guid`,
      [JSON.stringify(episodes.map(({ itunesId, guid, key }) => ({ itunesId, guid, key })))],
    );
    return new Map(rows.map((row) => [row.key, row.id]));
  }
}
