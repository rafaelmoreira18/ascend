import { Injectable } from '@nestjs/common';
import type { Day, Progress, XpSourceType } from '@ascend/domain';
import { progressFor } from '@ascend/domain';
import { uuidv7 } from '../../common/ids';
import { Db } from '../../database/db.service';

export interface XpSource {
  sourceType: XpSourceType;
  /** The habit, task, session, assessment or goal; the user id for a perfect day. */
  sourceId: string;
  day: Day;
}

/**
 * The XP ledger. Other modules award and revoke through this service and never touch `xp_events`.
 * Awarding is idempotent per (source, day) and undoing deletes the row, so totals are always a sum.
 */
@Injectable()
export class XpService {
  constructor(private readonly db: Db) {}

  /** Records the award unless it already exists. Returns true when a new row was written. */
  async award(source: XpSource, amount: number): Promise<boolean> {
    if (amount <= 0) return false;
    const inserted = await this.db.query(
      `INSERT INTO xp_events (id, user_id, day, source_type, source_id, amount)
       VALUES ($1, app.current_user_id(), $2, $3, $4, $5)
       ON CONFLICT (user_id, source_type, source_id, day) DO NOTHING
       RETURNING id`,
      [uuidv7(), source.day, source.sourceType, source.sourceId, amount],
    );
    return inserted.length > 0;
  }

  /** Removes the award of an action that was undone. Returns true when there was one. */
  async revoke(source: XpSource): Promise<boolean> {
    const removed = await this.db.execute(
      'DELETE FROM xp_events WHERE source_type = $1 AND source_id = $2 AND day = $3',
      [source.sourceType, source.sourceId, source.day],
    );
    return removed > 0;
  }

  /** Makes the ledger match a rule: the award exists exactly when `amount` is positive. */
  async reconcile(source: XpSource, amount: number): Promise<void> {
    if (amount > 0) await this.award(source, amount);
    else await this.revoke(source);
  }

  /** Awards of one source inside a range of days (a weekly habit has at most one per ISO week). */
  async awardsBetween(
    sourceType: XpSourceType,
    sourceId: string,
    from: Day,
    to: Day,
  ): Promise<Array<{ day: Day; amount: number }>> {
    return this.db.query(
      `SELECT day, amount FROM xp_events
       WHERE source_type = $1 AND source_id = $2 AND day BETWEEN $3 AND $4
       ORDER BY day`,
      [sourceType, sourceId, from, to],
    );
  }

  /** XP per source on one day, for a source type. */
  async awardedOn(sourceType: XpSourceType, day: Day): Promise<Map<string, number>> {
    const rows = await this.db.query<{ source_id: string; amount: number }>(
      'SELECT source_id, amount FROM xp_events WHERE source_type = $1 AND day = $2',
      [sourceType, day],
    );
    return new Map(rows.map((row) => [row.source_id, row.amount]));
  }

  /** XP per source over a range of days, for a source type. */
  async awardedBetween(sourceType: XpSourceType, from: Day, to: Day): Promise<Map<string, number>> {
    const rows = await this.db.query<{ source_id: string; amount: number }>(
      `SELECT source_id, sum(amount)::int AS amount FROM xp_events
       WHERE source_type = $1 AND day BETWEEN $2 AND $3
       GROUP BY source_id`,
      [sourceType, from, to],
    );
    return new Map(rows.map((row) => [row.source_id, row.amount]));
  }

  /** Days on which a source type was awarded, from `since` on. */
  async daysAwarded(sourceType: XpSourceType, since: Day): Promise<Set<Day>> {
    const rows = await this.db.query<{ day: Day }>(
      'SELECT DISTINCT day FROM xp_events WHERE source_type = $1 AND day >= $2',
      [sourceType, since],
    );
    return new Set(rows.map((row) => row.day));
  }

  async total(): Promise<number> {
    const row = await this.db.one<{ total: number }>(
      'SELECT coalesce(sum(amount), 0)::int AS total FROM xp_events',
    );
    return row?.total ?? 0;
  }

  async progress(): Promise<Progress> {
    return progressFor(await this.total());
  }
}
