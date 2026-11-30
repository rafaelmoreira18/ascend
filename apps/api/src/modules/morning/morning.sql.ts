import { Injectable } from '@nestjs/common';
import type { Day } from '@ascend/domain';
import { Db } from '../../database/db.service';

export interface MorningSessionRow {
  id: string;
  day: Day;
  gratitudes: string[];
  outcomes: string[];
  duration_seconds: number;
  completed_at: Date | null;
}

export interface MorningSessionWrite {
  gratitudes: string[] | null;
  outcomes: string[] | null;
  durationSeconds: number | null;
  complete: boolean;
}

const COLUMNS = 'id, day, gratitudes, outcomes, duration_seconds, completed_at';

@Injectable()
export class MorningSql {
  constructor(private readonly db: Db) {}

  find(day: Day): Promise<MorningSessionRow | undefined> {
    return this.db.one<MorningSessionRow>(`SELECT ${COLUMNS} FROM morning_sessions WHERE day = $1`, [day]);
  }

  /**
   * One statement for "create or change": a field that was not sent keeps its value, the duration never
   * goes back, and `completed_at` is set once and never cleared.
   */
  async upsert(id: string, day: Day, write: MorningSessionWrite): Promise<MorningSessionRow> {
    const row = await this.db.one<MorningSessionRow>(
      `INSERT INTO morning_sessions (id, user_id, day, gratitudes, outcomes, duration_seconds, completed_at)
       VALUES ($1, app.current_user_id(), $2, coalesce($3::text[], '{}'), coalesce($4::text[], '{}'),
               coalesce($5::int, 0), CASE WHEN $6 THEN now() END)
       ON CONFLICT (user_id, day) DO UPDATE SET
         gratitudes = coalesce($3::text[], morning_sessions.gratitudes),
         outcomes = coalesce($4::text[], morning_sessions.outcomes),
         duration_seconds = greatest(morning_sessions.duration_seconds, coalesce($5::int, 0)),
         completed_at = coalesce(morning_sessions.completed_at, CASE WHEN $6 THEN now() END)
       RETURNING ${COLUMNS}`,
      [id, day, write.gratitudes, write.outcomes, write.durationSeconds, write.complete],
    );
    if (!row) throw new Error('The morning session was not written');
    return row;
  }
}
