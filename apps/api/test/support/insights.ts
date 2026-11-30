import type { Day } from '@ascend/domain';
import { Client } from 'pg';
import { uuidv7 } from '../../src/common/ids';

/**
 * Writes history straight into the tables, as one user, the way the demo seeder does: the API only
 * accepts logs for the last week, and the insights need months. It runs as the schema owner with
 * `app.user_id` set, so row level security still checks every row, and it commits.
 */
export async function seedAs<T>(userId: string, work: (seed: Seeder) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: process.env.TEST_DATABASE_OWNER_URL });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.user_id', $1, true)`, [userId]);
    const result = await work(new Seeder(client, userId));
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

export interface SeedHabit {
  name: string;
  kind: 'build' | 'quit' | 'count' | 'timed' | 'weekly';
  startedOn: Day;
  target?: number;
  weekdays?: number[];
  lifeAreaId?: string | null;
  goalId?: string | null;
}

export class Seeder {
  private position = 100;

  constructor(
    private readonly client: Client,
    readonly userId: string,
  ) {}

  async areaIds(): Promise<Record<string, string>> {
    const { rows } = await this.client.query<{ key: string; id: string }>('SELECT key, id FROM life_areas');
    return Object.fromEntries(rows.map((row) => [row.key, row.id]));
  }

  async habit(habit: SeedHabit): Promise<string> {
    const id = uuidv7();
    await this.client.query(
      `INSERT INTO habits (id, user_id, life_area_id, goal_id, name, icon, kind, target, weekdays, xp, started_on, position)
       VALUES ($1, $2, $3, $4, $5, 'star', $6, $7, $8::smallint[], 10, $9, $10)`,
      [
        id,
        this.userId,
        habit.lifeAreaId ?? null,
        habit.goalId ?? null,
        habit.name,
        habit.kind,
        habit.target ?? 1,
        habit.weekdays ?? [0, 1, 2, 3, 4, 5, 6],
        habit.startedOn,
        (this.position += 1),
      ],
    );
    return id;
  }

  /** Archives a habit at an exact instant, given as a wall-clock time in a zone. */
  async archive(habitId: string, at: { day: Day; time: string; timezone: string }): Promise<void> {
    await this.client.query(
      `UPDATE habits SET archived_at = ($2::date + $3::time) AT TIME ZONE $4 WHERE id = $1`,
      [habitId, at.day, at.time, at.timezone],
    );
  }

  async log(habitId: string, day: Day, status: 'done' | 'slipped' | 'partial', value = 1): Promise<void> {
    await this.client.query(
      `INSERT INTO habit_logs (id, user_id, habit_id, day, status, value) VALUES ($1, $2, $3, $4, $5, $6)`,
      [uuidv7(), this.userId, habitId, day, status, value],
    );
  }

  /** `sourceId` defaults to a fresh id; a perfect day uses the user, like the API. */
  async xp(day: Day, sourceType: string, amount: number, sourceId: string = uuidv7()): Promise<void> {
    await this.client.query(
      `INSERT INTO xp_events (id, user_id, day, source_type, source_id, amount) VALUES ($1, $2, $3, $4, $5, $6)`,
      [uuidv7(), this.userId, day, sourceType, sourceId, amount],
    );
  }

  async perfectDay(day: Day): Promise<void> {
    await this.xp(day, 'perfect_day', 25, this.userId);
  }

  async goal(goal: {
    title: string;
    lifeAreaId?: string | null;
    targetDate?: Day | null;
    /** A local wall-clock time and the zone it is read in, to place the creation instant exactly. */
    createdAt: { day: Day; time: string; timezone: string };
    achieved?: boolean;
  }): Promise<string> {
    const id = uuidv7();
    await this.client.query(
      `INSERT INTO goals (id, user_id, life_area_id, title, result, purpose, target_date, status, achieved_at,
                          position, created_at)
       VALUES ($1, $2, $3, $4, 'A result', 'A purpose', $5, $6::varchar, CASE WHEN $6::varchar = 'achieved' THEN now() END, $7,
               ($8::date + $9::time) AT TIME ZONE $10)`,
      [
        id,
        this.userId,
        goal.lifeAreaId ?? null,
        goal.title,
        goal.targetDate ?? null,
        goal.achieved ? 'achieved' : 'active',
        (this.position += 1),
        goal.createdAt.day,
        goal.createdAt.time,
        goal.createdAt.timezone,
      ],
    );
    return id;
  }

  async task(goalId: string, title: string, doneOn: Day | null = null): Promise<void> {
    await this.client.query(
      `INSERT INTO goal_tasks (id, user_id, goal_id, title, done_on, done_at, position)
       VALUES ($1, $2, $3, $4, $5::date, CASE WHEN $5::date IS NOT NULL THEN now() END, $6)`,
      [uuidv7(), this.userId, goalId, title, doneOn, (this.position += 1)],
    );
  }

  async assessment(day: Day, scores: Record<string, number>): Promise<string> {
    const id = uuidv7();
    await this.client.query(`INSERT INTO wheel_assessments (id, user_id, assessed_on) VALUES ($1, $2, $3)`, [
      id,
      this.userId,
      day,
    ]);
    for (const [lifeAreaId, score] of Object.entries(scores)) {
      await this.client.query(
        `INSERT INTO wheel_scores (assessment_id, life_area_id, user_id, score) VALUES ($1, $2, $3, $4)`,
        [id, lifeAreaId, this.userId, score],
      );
    }
    return id;
  }
}
