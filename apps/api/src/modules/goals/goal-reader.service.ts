import { Injectable } from '@nestjs/common';
import type { Day } from '@ascend/domain';
import { averageRate, completionRate, goalProgress } from '@ascend/domain';
import type { HabitView } from '../habits/habit-reader.service';
import { HabitReader } from '../habits/habit-reader.service';
import type { GoalDetailDto, GoalDto, GoalHabitDto } from './dto/goal.dto';
import type { TaskDto } from './dto/task.dto';
import type { GoalWithCounts, TaskRow } from './goals.sql';
import { GoalsSql } from './goals.sql';

/**
 * Read side of the goals module: rows into the shapes of the API. The habits linked to a goal belong
 * to the habits module, so they are read through its `HabitReader`, never from its tables.
 */
@Injectable()
export class GoalReader {
  constructor(
    private readonly sql: GoalsSql,
    private readonly habits: HabitReader,
  ) {}

  async list(today: Day, filter: Parameters<GoalsSql['list']>[0] = {}): Promise<GoalDto[]> {
    const rows = await this.sql.list(filter);
    if (rows.length === 0) return [];
    const linked = await this.linkedHabits(today);
    return rows.map((row) => toGoal(row, linked.get(row.id) ?? []));
  }

  async one(id: string, today: Day): Promise<GoalDto | undefined> {
    return (await this.list(today, { id }))[0];
  }

  async detail(id: string, today: Day): Promise<GoalDetailDto | undefined> {
    const [row] = await this.sql.list({ id });
    if (!row) return undefined;
    const habits = (await this.linkedHabits(today)).get(id) ?? [];
    const tasks = await this.sql.tasks(id);
    return { ...toGoal(row, habits), tasks: tasks.map(toTask), habits };
  }

  /** Active habits by the goal they are linked to, each with its streak and 30-day completion rate. */
  private async linkedHabits(today: Day): Promise<Map<string, GoalHabitDto[]>> {
    const byGoal = new Map<string, GoalHabitDto[]>();
    for (const view of await this.habits.load()) {
      const goalId = view.row.goal_id;
      if (!goalId) continue;
      const list = byGoal.get(goalId) ?? [];
      list.push(this.toGoalHabit(view, today));
      byGoal.set(goalId, list);
    }
    return byGoal;
  }

  private toGoalHabit(view: HabitView, today: Day): GoalHabitDto {
    const { row } = view;
    return {
      id: row.id,
      name: row.name,
      icon: row.icon,
      kind: row.kind,
      streak: this.habits.streak(view, today),
      completionRate: completionRate(
        { kind: row.kind, target: row.target, weekdays: row.weekdays, startedOn: row.started_on },
        view.statuses,
        today,
      ),
    };
  }
}

function toGoal(row: GoalWithCounts, habits: GoalHabitDto[]): GoalDto {
  return {
    id: row.id,
    title: row.title,
    result: row.result,
    purpose: row.purpose,
    targetDate: row.target_date,
    lifeAreaId: row.life_area_id,
    status: row.status,
    achievedAt: row.achieved_at?.toISOString() ?? null,
    imageFileId: row.image_file_id,
    position: row.position,
    createdAt: row.created_at.toISOString(),
    taskTotal: row.task_total,
    taskDone: row.task_done,
    progress: goalProgress(row.task_done, row.task_total),
    habitCount: habits.length,
    habitRate: averageRate(habits.map((habit) => habit.completionRate)),
  };
}

export function toTask(row: TaskRow): TaskDto {
  return {
    id: row.id,
    goalId: row.goal_id,
    title: row.title,
    dueOn: row.due_on,
    doneAt: row.done_at?.toISOString() ?? null,
    doneOn: row.done_on,
    position: row.position,
  };
}
