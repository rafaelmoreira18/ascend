import { Injectable } from '@nestjs/common';
import type { Day } from '@ascend/domain';
import { MAX_LISTENED_PER_DAY_SECONDS, RESUME_MIN_SECONDS } from '@ascend/domain';
import { uuidv7 } from '../../common/ids';
import { Db } from '../../database/db.service';
import type { EpisodeRow } from './catalog/catalog.sql';
import { EPISODE, EPISODE_FROM } from './catalog/catalog.sql';

export interface ProgressRow {
  position_seconds: number;
  duration_seconds: number;
  completed_at: Date | null;
}

/**
 * Statements on what a user does with the catalog: `podcast_follows`, `queue_items`,
 * `listening_progress`, `listening_days`. Row level security scopes every one of them to the user.
 */
@Injectable()
export class ListeningSql {
  constructor(private readonly db: Db) {}

  async follow(showId: string): Promise<void> {
    await this.db.execute(
      `INSERT INTO podcast_follows (user_id, show_id) VALUES (app.current_user_id(), $1)
       ON CONFLICT (user_id, show_id) DO NOTHING`,
      [showId],
    );
  }

  async unfollow(showId: string): Promise<void> {
    await this.db.execute('DELETE FROM podcast_follows WHERE show_id = $1', [showId]);
  }

  queue(): Promise<EpisodeRow[]> {
    return this.db.query(
      `SELECT ${EPISODE} ${EPISODE_FROM} WHERE q.id IS NOT NULL ORDER BY q.position, q.created_at, q.id`,
    );
  }

  /** Which of these ids are episodes of the catalog. */
  async knownEpisodes(ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const rows = await this.db.query<{ id: string }>(
      'SELECT id FROM podcast_episodes WHERE id = ANY($1::uuid[])',
      [ids],
    );
    return new Set(rows.map((row) => row.id));
  }

  /** The queue becomes exactly `episodeIds`, in that order. */
  async replaceQueue(episodeIds: string[]): Promise<void> {
    await this.db.execute('DELETE FROM queue_items');
    if (episodeIds.length === 0) return;
    await this.db.execute(
      `INSERT INTO queue_items (id, user_id, episode_id, position)
       SELECT x.id, app.current_user_id(), x."episodeId", x.position
       FROM jsonb_to_recordset($1::jsonb) AS x(id uuid, "episodeId" uuid, position int)`,
      [JSON.stringify(episodeIds.map((episodeId, position) => ({ id: uuidv7(), episodeId, position })))],
    );
  }

  async removeFromQueue(episodeId: string): Promise<void> {
    await this.db.execute('DELETE FROM queue_items WHERE episode_id = $1', [episodeId]);
  }

  /**
   * Where the user is in an episode. Finishing stamps `completed_at` once; moving back into an episode
   * that was finished clears it, so listening again shows up in "continue listening" again.
   */
  async saveProgress(
    episodeId: string,
    positionSeconds: number,
    durationSeconds: number,
    finished: boolean,
  ): Promise<ProgressRow> {
    const row = await this.db.one<ProgressRow>(
      `INSERT INTO listening_progress (user_id, episode_id, position_seconds, duration_seconds, completed_at)
       VALUES (app.current_user_id(), $1, $2, $3, CASE WHEN $4 THEN now() END)
       ON CONFLICT (user_id, episode_id) DO UPDATE
         SET position_seconds = excluded.position_seconds,
             duration_seconds = excluded.duration_seconds,
             completed_at = CASE WHEN $4 THEN coalesce(listening_progress.completed_at, now()) END
       RETURNING position_seconds, duration_seconds, completed_at`,
      [episodeId, positionSeconds, durationSeconds, finished],
    );
    return row as ProgressRow;
  }

  /** Adds listening time to a day in one atomic statement and returns the day's new total. */
  async addListened(day: Day, seconds: number): Promise<number> {
    const row = await this.db.one<{ seconds: number }>(
      `INSERT INTO listening_days (user_id, day, seconds) VALUES (app.current_user_id(), $1, $2)
       ON CONFLICT (user_id, day) DO UPDATE SET seconds = least($3, listening_days.seconds + excluded.seconds)
       RETURNING seconds`,
      [day, seconds, MAX_LISTENED_PER_DAY_SECONDS],
    );
    return row?.seconds ?? 0;
  }

  async listenedOn(day: Day): Promise<number> {
    const row = await this.db.one<{ seconds: number }>('SELECT seconds FROM listening_days WHERE day = $1', [
      day,
    ]);
    return row?.seconds ?? 0;
  }

  /** Episodes started and not finished, the one touched last first. */
  continueListening(limit: number): Promise<EpisodeRow[]> {
    return this.db.query(
      `SELECT ${EPISODE} ${EPISODE_FROM}
       WHERE p.completed_at IS NULL AND p.position_seconds >= $1
       ORDER BY p.updated_at DESC, e.id
       LIMIT $2`,
      [RESUME_MIN_SECONDS, limit],
    );
  }
}
