import { Injectable } from '@nestjs/common';
import type { Day, HabitKind, LogStatus } from '@ascend/domain';
import { Db } from '../../database/db.service';
import type { SystemKey } from './dto/habit.dto';

export interface HabitRow {
  id: string;
  life_area_id: string | null;
  goal_id: string | null;
  name: string;
  detail: string;
  icon: string;
  kind: HabitKind;
  target: number;
  unit: string | null;
  weekdays: number[];
  xp: number;
  system_key: SystemKey | null;
  started_on: Day;
  archived_at: Date | null;
  position: number;
}

export interface HabitLogRow {
  habit_id: string;
  day: Day;
  status: LogStatus;
  value: number;
}

export interface NewHabit {
  id: string;
  lifeAreaId: string | null;
  goalId: string | null;
  name: string;
  detail: string;
  icon: string;
  kind: HabitKind;
  target: number;
  unit: string | null;
  weekdays: number[];
  xp: number;
  systemKey: SystemKey | null;
  startedOn: Day;
  position: number;
}

export type HabitChanges = Pick<
  NewHabit,
  'lifeAreaId' | 'goalId' | 'name' | 'detail' | 'icon' | 'target' | 'unit' | 'weekdays' | 'xp'
>;

const COLUMNS = `id, life_area_id, goal_id, name, detail, icon, kind, target, unit, weekdays, xp,
  system_key, started_on, archived_at, position`;

/** Every statement on `habits`, `habit_logs` and `habit_templates`. Row level security scopes them. */
@Injectable()
export class HabitsSql {
  constructor(private readonly db: Db) {}

  list(includeArchived: boolean): Promise<HabitRow[]> {
    return this.db.query(
      `SELECT ${COLUMNS} FROM habits WHERE ($1 OR archived_at IS NULL) ORDER BY position, created_at, id`,
      [includeArchived],
    );
  }

  find(id: string): Promise<HabitRow | undefined> {
    return this.db.one(`SELECT ${COLUMNS} FROM habits WHERE id = $1`, [id]);
  }

  /** Locks the habit so two writes to its logs (or to itself) run one after the other. */
  findForUpdate(id: string): Promise<HabitRow | undefined> {
    return this.db.one(`SELECT ${COLUMNS} FROM habits WHERE id = $1 FOR UPDATE`, [id]);
  }

  async nextPosition(): Promise<number> {
    const row = await this.db.one<{ next: number }>(
      'SELECT coalesce(max(position), -1) + 1 AS next FROM habits',
    );
    return row?.next ?? 0;
  }

  async insert(habits: NewHabit[]): Promise<void> {
    await this.db.execute(
      `INSERT INTO habits (id, user_id, life_area_id, goal_id, name, detail, icon, kind, target, unit, weekdays,
                           xp, system_key, started_on, position)
       SELECT x.id, app.current_user_id(), x."lifeAreaId", x."goalId", x.name, x.detail, x.icon, x.kind, x.target,
              x.unit, x.weekdays, x.xp, x."systemKey", x."startedOn", x.position
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id uuid, "lifeAreaId" uuid, "goalId" uuid, name text, detail text, icon text, kind text, target int,
         unit text, weekdays smallint[], xp int, "systemKey" text, "startedOn" date, position int)`,
      [JSON.stringify(habits)],
    );
  }

  async update(id: string, changes: HabitChanges): Promise<void> {
    await this.db.execute(
      `UPDATE habits
       SET life_area_id = $2, goal_id = $3, name = $4, detail = $5, icon = $6, target = $7, unit = $8,
           weekdays = $9::smallint[], xp = $10
       WHERE id = $1`,
      [
        id,
        changes.lifeAreaId,
        changes.goalId,
        changes.name,
        changes.detail,
        changes.icon,
        changes.target,
        changes.unit,
        changes.weekdays,
        changes.xp,
      ],
    );
  }

  async setArchived(id: string, archived: boolean): Promise<void> {
    await this.db.execute(
      `UPDATE habits SET archived_at = CASE WHEN $2 THEN coalesce(archived_at, now()) END WHERE id = $1`,
      [id, archived],
    );
  }

  /** A log written for a day before the habit started moves the start back to that day. */
  async moveStart(id: string, day: Day): Promise<void> {
    await this.db.execute('UPDATE habits SET started_on = $2 WHERE id = $1 AND started_on > $2', [id, day]);
  }

  /** Every log of the given habits: streaks need the whole history. */
  logs(habitIds: string[]): Promise<HabitLogRow[]> {
    if (habitIds.length === 0) return Promise.resolve([]);
    return this.db.query(
      'SELECT habit_id, day, status, value FROM habit_logs WHERE habit_id = ANY($1::uuid[])',
      [habitIds],
    );
  }

  async upsertLog(id: string, habitId: string, day: Day, status: LogStatus, value: number): Promise<void> {
    await this.db.execute(
      `INSERT INTO habit_logs (id, user_id, habit_id, day, status, value)
       VALUES ($1, app.current_user_id(), $2, $3, $4, $5)
       ON CONFLICT (habit_id, day) DO UPDATE SET status = excluded.status, value = excluded.value`,
      [id, habitId, day, status, value],
    );
  }

  async deleteLog(habitId: string, day: Day): Promise<void> {
    await this.db.execute('DELETE FROM habit_logs WHERE habit_id = $1 AND day = $2', [habitId, day]);
  }

  /** After a target change: a measured habit's log of the day is judged against the new target. */
  async rejudgeLog(habitId: string, day: Day, target: number): Promise<LogStatus | undefined> {
    const row = await this.db.one<{ status: LogStatus }>(
      `UPDATE habit_logs SET status = CASE WHEN value >= $3 THEN 'done' ELSE 'partial' END
       WHERE habit_id = $1 AND day = $2
       RETURNING status`,
      [habitId, day, target],
    );
    return row?.status;
  }

  /** Each active habit with its status on one day: the input of the perfect-day rule. */
  dayEntries(
    day: Day,
  ): Promise<Array<Pick<HabitRow, 'kind' | 'weekdays' | 'started_on'> & { status: LogStatus | null }>> {
    return this.db.query(
      `SELECT h.kind, h.weekdays, h.started_on, l.status
       FROM habits h
       LEFT JOIN habit_logs l ON l.habit_id = h.id AND l.day = $1
       WHERE h.archived_at IS NULL`,
      [day],
    );
  }

  templates(): Promise<
    Array<{
      key: string;
      kind: HabitKind;
      name_key: string;
      detail_key: string;
      icon: string;
      target: number;
      unit: string | null;
      area_key: string;
      xp: number;
    }>
  > {
    return this.db.query(
      `SELECT key, kind, name_key, detail_key, icon, target, unit, area_key, xp
       FROM habit_templates ORDER BY position, key`,
    );
  }
}
