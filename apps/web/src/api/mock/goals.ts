import type { Goal, GoalDetail, GoalHabit, GoalResult, Task, TaskResult, TodayTask } from '@ascend/contracts';
import {
  XP,
  averageRate,
  completionRate,
  computeStreak,
  goalProgress,
  goalTransition,
  isDay,
  isWritableDay,
  moveItem,
  type GoalTransition,
} from '@ascend/domain';
import { invalid, noContent, notFound, ok, problem, text, type Ctx, type Route } from './http';
import { activeHabits, localDay, logsOf, progressOf } from './ledger';
import { uid, type MockGoal, type MockState } from './state';

/** `/goals` and `/tasks`, with the rules of `@ascend/domain` (goals.ts): progress, transitions, habit rates. */

const tasksOf = (state: MockState, goalId: string): Task[] =>
  state.tasks.filter((task) => task.goalId === goalId).sort((a, b) => a.position - b.position);

function renumber(tasks: Task[]): void {
  tasks.forEach((task, position) => {
    task.position = position;
  });
}

function linkedHabits(state: MockState, goalId: string, today: string): GoalHabit[] {
  return activeHabits(state)
    .filter((habit) => habit.goalId === goalId)
    .map((habit) => {
      const logs = logsOf(state, habit);
      return {
        id: habit.id,
        name: habit.name,
        icon: habit.icon,
        kind: habit.kind,
        streak: computeStreak(habit, logs, today),
        completionRate: completionRate(habit, logs, today),
      };
    });
}

function toGoal(state: MockState, goal: MockGoal, today: string): Goal {
  const { startedOn: _startedOn, achievedOn: _achievedOn, ...row } = goal;
  const tasks = tasksOf(state, goal.id);
  const habits = linkedHabits(state, goal.id, today);
  const taskDone = tasks.filter((task) => task.doneAt).length;
  return {
    ...row,
    taskTotal: tasks.length,
    taskDone,
    progress: goalProgress(taskDone, tasks.length),
    habitCount: habits.length,
    habitRate: averageRate(habits.map((habit) => habit.completionRate)),
  };
}

const toDetail = (state: MockState, goal: MockGoal, today: string): GoalDetail => ({
  ...toGoal(state, goal, today),
  tasks: tasksOf(state, goal.id),
  habits: linkedHabits(state, goal.id, today),
});

/** Tasks of active goals due on the day, overdue, or done on the day: open ones first, oldest due first. */
export function todayTasks(state: MockState, day: string): TodayTask[] {
  const goals = new Map(
    state.goals.filter((goal) => goal.status === 'active').map((goal) => [goal.id, goal]),
  );
  return state.tasks
    .filter(
      (task) =>
        goals.has(task.goalId) &&
        (task.doneAt ? task.doneOn === day : task.dueOn !== null && task.dueOn <= day),
    )
    .sort(
      (a, b) =>
        Number(Boolean(a.doneAt)) - Number(Boolean(b.doneAt)) ||
        (a.dueOn ?? '9999').localeCompare(b.dueOn ?? '9999') ||
        (goals.get(a.goalId)?.position ?? 0) - (goals.get(b.goalId)?.position ?? 0) ||
        a.position - b.position,
    )
    .map((task) => ({
      id: task.id,
      goalId: task.goalId,
      goalTitle: goals.get(task.goalId)?.title ?? '',
      title: task.title,
      dueOn: task.dueOn,
      overdue: task.doneAt === null && task.dueOn !== null && task.dueOn < day,
      doneAt: task.doneAt,
    }));
}

/** Reads the writable part of a goal; `fields` names what is wrong, like the validation of the API. */
function readGoal(state: MockState, input: Record<string, unknown>, partial: boolean) {
  const fields: Record<string, string[]> = {};
  const changes: Partial<MockGoal> = {};
  for (const key of ['title', 'result', 'purpose'] as const) {
    if (partial && input[key] === undefined) continue;
    if (!text(input[key])) fields[key] = ['isNotEmpty'];
    changes[key] = text(input[key]);
  }
  if (input.targetDate !== undefined) {
    if (input.targetDate !== null && !isDay(input.targetDate)) fields.targetDate = ['isDay'];
    changes.targetDate = input.targetDate as string | null;
  }
  if (input.lifeAreaId !== undefined) {
    if (input.lifeAreaId !== null && !state.areas.some((area) => area.id === input.lifeAreaId))
      fields.lifeAreaId = ['notFound'];
    changes.lifeAreaId = input.lifeAreaId as string | null;
  }
  if (input.imageFileId !== undefined) {
    if (input.imageFileId !== null && !state.files[String(input.imageFileId)]?.ready)
      fields.imageFileId = ['notFound'];
    changes.imageFileId = input.imageFileId as string | null;
  }
  return Object.keys(fields).length ? { fields } : { changes };
}

function taskRoute({ state, is, input, today }: Ctx) {
  const taskResult = (task: Task): TaskResult => ({
    ...task,
    xpAwarded: task.doneOn ? XP.task : 0,
    progress: progressOf(state, today),
  });

  const toggle = is('POST', /^\/tasks\/([^/]+)\/(done|undone)$/);
  if (toggle) {
    const task = state.tasks.find((item) => item.id === toggle[1]);
    if (!task) return notFound();
    if (toggle[2] === 'undone') {
      task.doneAt = null;
      task.doneOn = null;
    } else if (!task.doneAt) {
      // A done task stays done: the first check wins, which is what makes a replay harmless.
      const day = input.day === undefined ? today : input.day;
      if (!isDay(day) || !isWritableDay(day, today)) return problem(422, 'day_out_of_range');
      task.doneAt = new Date().toISOString();
      task.doneOn = day;
    }
    return ok(taskResult(task));
  }

  const one = /^\/tasks\/([^/]+)$/;
  const patch = is('PATCH', one);
  if (patch) {
    const task = state.tasks.find((item) => item.id === patch[1]);
    if (!task) return notFound();
    if (input.title !== undefined) {
      if (!text(input.title)) return invalid({ title: ['isNotEmpty'] });
      task.title = text(input.title);
    }
    if (input.dueOn !== undefined) {
      if (input.dueOn !== null && !isDay(input.dueOn)) return invalid({ dueOn: ['isDay'] });
      task.dueOn = input.dueOn;
    }
    if (typeof input.position === 'number') {
      const siblings = tasksOf(state, task.goalId);
      renumber(moveItem(siblings, siblings.indexOf(task), input.position));
    }
    return ok(task);
  }

  const remove = is('DELETE', one);
  if (remove) {
    const task = state.tasks.find((item) => item.id === remove[1]);
    if (!task) return notFound();
    // Deleting is not undoing: what the task earned stays in the account.
    if (task.doneOn) state.otherXp += XP.task;
    state.tasks = state.tasks.filter((item) => item !== task);
    renumber(tasksOf(state, task.goalId));
    return noContent();
  }
  return null;
}

export const goalsRoute: Route = (ctx) => {
  const { state, is, query, input, today } = ctx;

  if (is('GET', /^\/goals$/)) {
    const status = query.get('status');
    const list = state.goals
      .filter((goal) => !status || goal.status === status)
      .sort((a, b) => a.position - b.position);
    return ok(list.map((goal) => toGoal(state, goal, today)));
  }

  if (is('POST', /^\/goals$/)) {
    const read = readGoal(state, input, false);
    if (read.fields) return invalid(read.fields);
    const now = new Date().toISOString();
    const goal: MockGoal = {
      id: uid(),
      title: '',
      result: '',
      purpose: '',
      targetDate: null,
      lifeAreaId: null,
      imageFileId: null,
      ...read.changes,
      status: 'active',
      achievedAt: null,
      achievedOn: null,
      position: state.goals.reduce((max, item) => Math.max(max, item.position), -1) + 1,
      createdAt: now,
      startedOn: localDay(state, now),
    };
    state.goals.push(goal);
    return ok(toDetail(state, goal, today), 201);
  }

  const match = /^\/goals\/([^/]+)(?:\/(achieve|archive|reopen|tasks))?$/.exec(ctx.path);
  if (match) {
    const goal = state.goals.find((item) => item.id === match[1]);
    if (!goal) return notFound();
    const [, , action] = match;

    if (ctx.method === 'GET' && !action) return ok(toDetail(state, goal, today));

    if (ctx.method === 'PATCH' && !action) {
      const read = readGoal(state, input, true);
      if (read.fields) return invalid(read.fields);
      Object.assign(goal, read.changes);
      return ok(toDetail(state, goal, today));
    }

    if (ctx.method === 'POST' && action === 'tasks') {
      if (!text(input.title)) return invalid({ title: ['isNotEmpty'] });
      if (input.dueOn != null && !isDay(input.dueOn)) return invalid({ dueOn: ['isDay'] });
      const task: Task = {
        id: uid(),
        goalId: goal.id,
        title: text(input.title),
        dueOn: (input.dueOn as string | null | undefined) ?? null,
        doneAt: null,
        doneOn: null,
        position: tasksOf(state, goal.id).length,
      };
      state.tasks.push(task);
      return ok(task, 201);
    }

    if (ctx.method === 'POST' && action) {
      const next = goalTransition(goal.status, action as GoalTransition);
      // The goal must be reopened before it can be archived or achieved again.
      if (next === 'refused')
        return problem(409, goal.status === 'achieved' ? 'goal_achieved' : 'goal_archived');
      if (next !== 'same') {
        goal.status = next.to;
        const now = new Date().toISOString();
        goal.achievedAt = next.to === 'achieved' ? now : null;
        goal.achievedOn = next.to === 'achieved' ? today : null;
      }
      const body: GoalResult = {
        ...toGoal(state, goal, today),
        xpAwarded: goal.status === 'achieved' ? XP.goalAchieved : 0,
        account: progressOf(state, today),
      };
      return ok(body);
    }
  }

  return taskRoute(ctx);
};
