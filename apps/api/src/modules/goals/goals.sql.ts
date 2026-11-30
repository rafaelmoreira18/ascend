import { Injectable } from '@nestjs/common';
import type { Day, GoalStatus } from '@ascend/domain';
import { Db } from '../../database/db.service';

export interface GoalRow {
  id: string;
  life_area_id: string | null;
  title: string;
  result: string;
  purpose: string;
  target_date: Day | null;
  status: GoalStatus;
  achieved_at: Date | null;
  image_file_id: string | null;
  position: number;
  created_at: Date;
}

export interface GoalWithCounts extends GoalRow {
  task_total: number;
  task_done: number;
}

export interface GoalFields {
  lifeAreaId: string | null;
  title: string;
  result: string;
  purpose: string;
  targetDate: Day | null;
  imageFileId: string | null;
}

export interface TaskRow {
  id: string;
  goal_id: string;
  title: string;
  due_on: Day | null;
  done_at: Date | null;
  done_on: Day | null;
  position: number;
}

const GOAL_COLUMNS = `id, life_area_id, title, result, purpose, target_date, status, achieved_at,
  image_file_id, position, created_at`;
const TASK_COLUMNS = 'id, goal_id, title, due_on, done_at, done_on, position';

/** Every statement on `goals` and `goal_tasks`. Row level security scopes them to the user. */
@Injectable()
export class GoalsSql {
  constructor(private readonly db: Db) {}

  /** Goals with their task counts, in position order. `id` narrows the list to one goal. */
  list(filter: { status?: GoalStatus; id?: string } = {}): Promise<GoalWithCounts[]> {
    return this.db.query(
      `SELECT ${GOAL_COLUMNS.replace(/(\w+)/g, 'g.$1')},
              coalesce(t.total, 0)::int AS task_total, coalesce(t.done, 0)::int AS task_done
       FROM goals g
       LEFT JOIN (
         SELECT goal_id, count(*) AS total, count(done_at) AS done FROM goal_tasks GROUP BY goal_id
       ) t ON t.goal_id = g.id
       WHERE ($1::text IS NULL OR g.status = $1) AND ($2::uuid IS NULL OR g.id = $2)
       ORDER BY g.position, g.created_at, g.id`,
      [filter.status ?? null, filter.id ?? null],
    );
  }

  /** Locks the goal: transitions and the writes to its tasks run one after the other. */
  findForUpdate(id: string): Promise<GoalRow | undefined> {
    return this.db.one(`SELECT ${GOAL_COLUMNS} FROM goals WHERE id = $1 FOR UPDATE`, [id]);
  }

  async nextPosition(): Promise<number> {
    const row = await this.db.one<{ next: number }>(
      'SELECT coalesce(max(position), -1) + 1 AS next FROM goals',
    );
    return row?.next ?? 0;
  }

  async insert(id: string, fields: GoalFields, position: number): Promise<void> {
    await this.db.execute(
      `INSERT INTO goals (id, user_id, life_area_id, title, result, purpose, target_date, image_file_id, position)
       VALUES ($1, app.current_user_id(), $2, $3, $4, $5, $6, $7, $8)`,
      [
        id,
        fields.lifeAreaId,
        fields.title,
        fields.result,
        fields.purpose,
        fields.targetDate,
        fields.imageFileId,
        position,
      ],
    );
  }

  async update(id: string, fields: GoalFields): Promise<void> {
    await this.db.execute(
      `UPDATE goals
       SET life_area_id = $2, title = $3, result = $4, purpose = $5, target_date = $6, image_file_id = $7
       WHERE id = $1`,
      [
        id,
        fields.lifeAreaId,
        fields.title,
        fields.result,
        fields.purpose,
        fields.targetDate,
        fields.imageFileId,
      ],
    );
  }

  /** `achieved_at` exists exactly while the goal is achieved (the table checks it too). */
  async setStatus(id: string, status: GoalStatus): Promise<void> {
    await this.db.execute(
      `UPDATE goals
       SET status = $2::text, achieved_at = CASE WHEN $2::text = 'achieved' THEN now() END
       WHERE id = $1`,
      [id, status],
    );
  }

  tasks(goalId: string): Promise<TaskRow[]> {
    return this.db.query(
      `SELECT ${TASK_COLUMNS} FROM goal_tasks WHERE goal_id = $1 ORDER BY position, created_at, id`,
      [goalId],
    );
  }

  findTask(id: string): Promise<TaskRow | undefined> {
    return this.db.one(`SELECT ${TASK_COLUMNS} FROM goal_tasks WHERE id = $1`, [id]);
  }

  /** The goal a task belongs to, without locking anything: the caller locks the goal next. */
  async goalOfTask(taskId: string): Promise<string | undefined> {
    const row = await this.db.one<{ goal_id: string }>('SELECT goal_id FROM goal_tasks WHERE id = $1', [
      taskId,
    ]);
    return row?.goal_id;
  }

  async insertTask(
    id: string,
    goalId: string,
    title: string,
    dueOn: Day | null,
    position: number,
  ): Promise<void> {
    await this.db.execute(
      `INSERT INTO goal_tasks (id, user_id, goal_id, title, due_on, position)
       VALUES ($1, app.current_user_id(), $2, $3, $4, $5)`,
      [id, goalId, title, dueOn, position],
    );
  }

  async updateTask(id: string, title: string, dueOn: Day | null): Promise<void> {
    await this.db.execute('UPDATE goal_tasks SET title = $2, due_on = $3 WHERE id = $1', [id, title, dueOn]);
  }

  /** Writes the order of a goal's tasks: each id gets its index in the list. */
  async setTaskPositions(ids: string[]): Promise<void> {
    await this.db.execute(
      `UPDATE goal_tasks t SET position = x.position - 1
       FROM unnest($1::uuid[]) WITH ORDINALITY AS x(id, position)
       WHERE t.id = x.id AND t.position <> x.position - 1`,
      [ids],
    );
  }

  /** `day` is the user's day of the check; `null` reopens the task. */
  async setTaskDone(id: string, day: Day | null): Promise<void> {
    await this.db.execute(
      `UPDATE goal_tasks
       SET done_on = $2::date, done_at = CASE WHEN $2::date IS NULL THEN NULL ELSE now() END
       WHERE id = $1`,
      [id, day],
    );
  }

  async deleteTask(id: string): Promise<void> {
    await this.db.execute('DELETE FROM goal_tasks WHERE id = $1', [id]);
  }
}
