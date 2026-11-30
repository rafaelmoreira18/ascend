import type { Day, XpSourceType } from '@ascend/domain';
import type { Db } from '../../database/db.service';

export interface DemoXpEvent {
  id: string;
  day: Day;
  sourceType: XpSourceType;
  sourceId: string;
  amount: number;
}

/** One statement for any number of ledger rows. A row that already exists is left alone. */
export async function insertXpEvents(db: Db, events: DemoXpEvent[]): Promise<void> {
  if (events.length === 0) return;
  await db.execute(
    `INSERT INTO xp_events (id, user_id, day, source_type, source_id, amount)
     SELECT x.id, app.current_user_id(), x.day, x."sourceType", x."sourceId", x.amount
     FROM jsonb_to_recordset($1::jsonb)
       AS x(id uuid, day date, "sourceType" text, "sourceId" uuid, amount int)
     ON CONFLICT (user_id, source_type, source_id, day) DO NOTHING`,
    [JSON.stringify(events)],
  );
}

export interface DemoHabitLog {
  id: string;
  habitId: string;
  day: Day;
  status: 'done' | 'slipped' | 'partial';
  value: number;
}

export async function insertHabitLogs(db: Db, logs: DemoHabitLog[]): Promise<void> {
  if (logs.length === 0) return;
  await db.execute(
    `INSERT INTO habit_logs (id, user_id, habit_id, day, status, value)
     SELECT x.id, app.current_user_id(), x."habitId", x.day, x.status, x.value
     FROM jsonb_to_recordset($1::jsonb)
       AS x(id uuid, "habitId" uuid, day date, status text, value int)`,
    [JSON.stringify(logs)],
  );
}
