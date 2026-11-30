import { Injectable } from '@nestjs/common';
import type { Day } from '@ascend/domain';
import { XP, dayOf, isWritableDay, moveItem } from '@ascend/domain';
import { AppError, notFound } from '../../common/app-error';
import type { AuthContext } from '../../common/auth-context';
import { uuidv7 } from '../../common/ids';
import { XpService } from '../xp/xp.service';
import type { TaskDto, TaskInputDto, TaskPatchDto, TaskResultDto } from './dto/task.dto';
import { toTask } from './goal-reader.service';
import type { TaskRow } from './goals.sql';
import { GoalsSql } from './goals.sql';

/**
 * Tasks of a goal. Every write locks the goal first, so two writes to the same list (a reorder and a
 * new task, a double tap on a check) run one after the other.
 */
@Injectable()
export class TasksService {
  constructor(
    private readonly sql: GoalsSql,
    private readonly xp: XpService,
  ) {}

  async create(goalId: string, input: TaskInputDto): Promise<TaskDto> {
    if (!(await this.sql.findForUpdate(goalId))) throw notFound('Goal');
    const id = uuidv7();
    const tasks = await this.sql.tasks(goalId);
    const position = tasks.reduce((max, task) => Math.max(max, task.position), -1) + 1;
    await this.sql.insertTask(id, goalId, input.title, input.dueOn ?? null, position);
    return toTask((await this.sql.findTask(id)) as TaskRow);
  }

  async update(id: string, patch: TaskPatchDto): Promise<TaskDto> {
    const current = await this.lock(id);
    await this.sql.updateTask(
      id,
      patch.title ?? current.title,
      // `undefined` keeps the date; `null` clears it.
      patch.dueOn === undefined ? current.due_on : patch.dueOn,
    );
    if (patch.position !== undefined && patch.position !== null) {
      const ids = (await this.sql.tasks(current.goal_id)).map((task) => task.id);
      await this.sql.setTaskPositions(moveItem(ids, ids.indexOf(id), patch.position));
    }
    return toTask((await this.sql.findTask(id)) as TaskRow);
  }

  /**
   * Checks the task on the user's day and awards its XP on that day. A task that is already done stays
   * as it is (the first check wins), so replaying the request is harmless.
   */
  async done(user: AuthContext, id: string, requested: Day | undefined): Promise<TaskResultDto> {
    const today = dayOf(new Date(), user.timezone);
    const day = requested ?? today;
    if (!isWritableDay(day, today)) {
      throw new AppError(
        422,
        'day_out_of_range',
        `day must be between seven days ago and tomorrow (today is ${today})`,
      );
    }
    const current = await this.lock(id);
    if (!current.done_on) {
      await this.sql.setTaskDone(id, day);
      await this.xp.award({ sourceType: 'task', sourceId: id, day }, XP.task);
    }
    return this.result(id);
  }

  /** Reopens the task and removes the XP it had earned. */
  async undone(id: string): Promise<TaskResultDto> {
    const current = await this.lock(id);
    if (current.done_on) {
      await this.xp.revoke({ sourceType: 'task', sourceId: id, day: current.done_on });
      await this.sql.setTaskDone(id, null);
    }
    return this.result(id);
  }

  /** Deleting is not undoing: a task that was done keeps the XP it earned. */
  async remove(id: string): Promise<void> {
    const current = await this.lock(id);
    await this.sql.deleteTask(id);
    const rest = (await this.sql.tasks(current.goal_id)).map((task) => task.id);
    await this.sql.setTaskPositions(rest);
  }

  private async lock(id: string): Promise<TaskRow> {
    const goalId = await this.sql.goalOfTask(id);
    if (!goalId || !(await this.sql.findForUpdate(goalId))) throw notFound('Task');
    // Read again under the lock: the task may have changed, or gone, while we waited for it.
    const task = await this.sql.findTask(id);
    if (!task) throw notFound('Task');
    return task;
  }

  private async result(id: string): Promise<TaskResultDto> {
    const task = (await this.sql.findTask(id)) as TaskRow;
    const xpAwarded = task.done_on
      ? (await this.xp.awardsBetween('task', id, task.done_on, task.done_on)).reduce(
          (sum, award) => sum + award.amount,
          0,
        )
      : 0;
    return { ...toTask(task), xpAwarded, progress: await this.xp.progress() };
  }
}
