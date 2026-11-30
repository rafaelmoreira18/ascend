import { Injectable } from '@nestjs/common';
import { Db } from '../../../database/db.service';
import type { DirectoryShow } from './itunes.mapper';
import type { FeedEpisode } from './rss';

export interface ShowRow {
  id: string;
  /** bigint: the driver hands it over as text. */
  itunes_id: string;
  title: string;
  author: string;
  feed_url: string;
  artwork_url: string | null;
  /** Topic keys (see `topics.ts`), not the directory's own genre names. */
  genres: string[];
  description: string;
  episodes_fetched_at: Date | null;
  followed: boolean;
}

export interface EpisodeRow {
  id: string;
  show_id: string;
  show_title: string;
  show_artwork_url: string | null;
  title: string;
  description: string;
  published_at: Date | null;
  duration_seconds: number | null;
  audio_url: string;
  artwork_url: string | null;
  position_seconds: number | null;
  progress_duration_seconds: number | null;
  completed_at: Date | null;
  progress_updated_at: Date | null;
  queued: boolean;
}

/** Where a page of episodes starts: after this publication instant and id. */
export interface EpisodeCursor {
  publishedAt: string;
  id: string;
}

const SHOW = `s.id, s.itunes_id, s.title, s.author, s.feed_url, s.artwork_url, s.genres, s.description,
  s.episodes_fetched_at, (f.show_id IS NOT NULL) AS followed`;
/** Row level security makes the join return the follow of the signed-in user only. */
const SHOW_FROM = `FROM podcast_shows s LEFT JOIN podcast_follows f ON f.show_id = s.id`;

/** An episode with what the signed-in user did with it; the two user tables are scoped by RLS. */
export const EPISODE = `e.id, e.show_id, s.title AS show_title, s.artwork_url AS show_artwork_url, e.title,
  e.description, e.published_at, e.duration_seconds, e.audio_url, e.artwork_url,
  p.position_seconds, p.duration_seconds AS progress_duration_seconds, p.completed_at,
  p.updated_at AS progress_updated_at, (q.id IS NOT NULL) AS queued`;
export const EPISODE_FROM = `FROM podcast_episodes e
  JOIN podcast_shows s ON s.id = e.show_id
  LEFT JOIN listening_progress p ON p.episode_id = e.id
  LEFT JOIN queue_items q ON q.episode_id = e.id`;

/** Episodes without a date sort as the oldest. */
const PUBLISHED = `coalesce(e.published_at, 'epoch'::timestamptz)`;

/** Statements on the shared catalog: `podcast_shows` and `podcast_episodes` (no user, no RLS). */
@Injectable()
export class CatalogSql {
  constructor(private readonly db: Db) {}

  /**
   * Adds the shows of a directory answer, or brings the ones already known up to date (feeds move).
   * Rows go in id order so two searches that overlap lock them in the same order.
   */
  async upsertShows(shows: Array<DirectoryShow & { id: string }>): Promise<void> {
    if (shows.length === 0) return;
    const ordered = [...shows].sort((a, b) => a.itunesId - b.itunesId);
    await this.db.execute(
      `INSERT INTO podcast_shows (id, itunes_id, title, author, feed_url, artwork_url, genres)
       SELECT x.id, x."itunesId", x.title, x.author, x."feedUrl", x."artworkUrl", x.topics
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id uuid, "itunesId" bigint, title text, author text, "feedUrl" text, "artworkUrl" text, topics text[])
       ORDER BY x."itunesId"
       ON CONFLICT (itunes_id) DO UPDATE
         SET title = excluded.title, author = excluded.author, feed_url = excluded.feed_url,
             artwork_url = excluded.artwork_url, genres = excluded.genres
         WHERE (podcast_shows.title, podcast_shows.author, podcast_shows.feed_url, podcast_shows.artwork_url,
                podcast_shows.genres)
           IS DISTINCT FROM (excluded.title, excluded.author, excluded.feed_url, excluded.artwork_url,
                             excluded.genres)`,
      [JSON.stringify(ordered)],
    );
  }

  /** Shows by their directory ids, in the order of `itunesIds`. */
  showsByItunesIds(itunesIds: number[]): Promise<ShowRow[]> {
    if (itunesIds.length === 0) return Promise.resolve([]);
    return this.db.query(
      `SELECT ${SHOW} ${SHOW_FROM}
       JOIN unnest($1::bigint[]) WITH ORDINALITY AS wanted(itunes_id, rank) ON wanted.itunes_id = s.itunes_id
       ORDER BY wanted.rank`,
      [itunesIds],
    );
  }

  findShow(id: string): Promise<ShowRow | undefined> {
    return this.db.one(`SELECT ${SHOW} ${SHOW_FROM} WHERE s.id = $1`, [id]);
  }

  /** The shows the signed-in user follows, the latest follow first. */
  followedShows(): Promise<ShowRow[]> {
    return this.db.query(
      `SELECT ${SHOW} FROM podcast_shows s JOIN podcast_follows f ON f.show_id = s.id
       ORDER BY f.created_at DESC, s.id`,
    );
  }

  async countEpisodes(showId: string): Promise<number> {
    const row = await this.db.one<{ total: number }>(
      'SELECT count(*)::int AS total FROM podcast_episodes WHERE show_id = $1',
      [showId],
    );
    return row?.total ?? 0;
  }

  /** New episodes are inserted; known ones (same guid) are corrected when the feed changed them. */
  async upsertEpisodes(showId: string, episodes: Array<FeedEpisode & { id: string }>): Promise<void> {
    if (episodes.length === 0) return;
    await this.db.execute(
      `INSERT INTO podcast_episodes (id, show_id, guid, title, description, published_at, duration_seconds,
                                     audio_url, artwork_url)
       SELECT x.id, $1, x.guid, x.title, x.description, x."publishedAt", x."durationSeconds", x."audioUrl",
              x."artworkUrl"
       FROM jsonb_to_recordset($2::jsonb) AS x(
         id uuid, guid text, title text, description text, "publishedAt" timestamptz, "durationSeconds" int,
         "audioUrl" text, "artworkUrl" text)
       ORDER BY x.guid
       ON CONFLICT (show_id, guid) DO UPDATE
         SET title = excluded.title, description = excluded.description, published_at = excluded.published_at,
             duration_seconds = excluded.duration_seconds, audio_url = excluded.audio_url,
             artwork_url = excluded.artwork_url
         WHERE (podcast_episodes.title, podcast_episodes.description, podcast_episodes.published_at,
                podcast_episodes.duration_seconds, podcast_episodes.audio_url, podcast_episodes.artwork_url)
           IS DISTINCT FROM (excluded.title, excluded.description, excluded.published_at,
                             excluded.duration_seconds, excluded.audio_url, excluded.artwork_url)`,
      [showId, JSON.stringify(episodes)],
    );
  }

  /** Records that the feed was read now. The description comes from the feed: the directory has none. */
  async markFetched(showId: string, description: string | null): Promise<void> {
    await this.db.execute(
      `UPDATE podcast_shows
       SET episodes_fetched_at = now(), description = coalesce(nullif($2, ''), description)
       WHERE id = $1`,
      [showId, description],
    );
  }

  /** One page of a show's episodes, newest first, starting after the cursor. */
  episodesPage(showId: string, cursor: EpisodeCursor | null, limit: number): Promise<EpisodeRow[]> {
    return this.db.query(
      `SELECT ${EPISODE} ${EPISODE_FROM}
       WHERE e.show_id = $1
         AND ($2::timestamptz IS NULL OR (${PUBLISHED}, e.id) < ($2::timestamptz, $3::uuid))
       ORDER BY ${PUBLISHED} DESC, e.id DESC
       LIMIT $4`,
      [showId, cursor?.publishedAt ?? null, cursor?.id ?? null, limit],
    );
  }

  findEpisode(id: string): Promise<EpisodeRow | undefined> {
    return this.db.one(`SELECT ${EPISODE} ${EPISODE_FROM} WHERE e.id = $1`, [id]);
  }

  /** Followed shows whose feed was read longest ago. Needs no user: the count lives on the catalog row. */
  staleFollowed(
    olderThanSeconds: number,
    limit: number,
  ): Promise<Array<Pick<ShowRow, 'id' | 'title' | 'feed_url'>>> {
    return this.db.query(
      `SELECT id, title, feed_url FROM podcast_shows
       WHERE follower_count > 0
         AND (episodes_fetched_at IS NULL OR episodes_fetched_at < now() - make_interval(secs => $1))
       ORDER BY episodes_fetched_at NULLS FIRST
       LIMIT $2`,
      [olderThanSeconds, limit],
    );
  }
}
