import type { Goal, GoalDetail } from '@ascend/contracts';
import { XP, goalProgress, moveItem, progressFor } from '@ascend/domain';
import type { Progress, Today } from '@/api/types';

/** What a check does to a goal's counters: +1 when it completes a task, -1 when it reopens one. */
function countersAfter<T extends Goal>(goal: T, step: number): T {
  const taskDone = Math.min(goal.taskTotal, Math.max(0, goal.taskDone + step));
  return { ...goal, taskDone, progress: goalProgress(taskDone, goal.taskTotal) };
}

/**
 * The goal page after a task is checked or unchecked, as the API will answer: the task carries the day
 * it was done on, and the goal's progress follows. Returns the same object when nothing changes.
 */
export function toggleInDetail(
  goal: GoalDetail,
  taskId: string,
  done: boolean,
  day: string,
  now: string,
): GoalDetail {
  const task = goal.tasks.find((item) => item.id === taskId);
  if (!task || Boolean(task.doneAt) === done) return goal;
  const tasks = goal.tasks.map((item) =>
    item.id === taskId ? { ...item, doneAt: done ? now : null, doneOn: done ? day : null } : item,
  );
  return { ...countersAfter(goal, done ? 1 : -1), tasks };
}

export function toggleInList(goals: readonly Goal[], goalId: string, done: boolean): Goal[] {
  return goals.map((goal) => (goal.id === goalId ? countersAfter(goal, done ? 1 : -1) : goal));
}

/** Today keeps a checked task in place (it only leaves the list on the next day) and moves the XP. */
export function toggleInToday(today: Today, taskId: string, done: boolean, now: string): Today {
  const task = today.tasks.find((item) => item.id === taskId);
  if (!task || Boolean(task.doneAt) === done) return today;
  return {
    ...today,
    tasks: today.tasks.map((item) =>
      item.id === taskId
        ? {
            ...item,
            doneAt: done ? now : null,
            overdue: !done && item.dueOn !== null && item.dueOn < today.day,
          }
        : item,
    ),
    progress: progressAfterTask(today.progress, done),
  };
}

export function progressAfterTask(progress: Progress, done: boolean): Progress {
  return progressFor(Math.max(0, progress.xp + (done ? XP.task : -XP.task)));
}

/** The goal page with one task moved to another place, positions renumbered as the API does. */
export function reorderInDetail(goal: GoalDetail, taskId: string, toIndex: number): GoalDetail {
  const from = goal.tasks.findIndex((task) => task.id === taskId);
  if (from === -1) return goal;
  const tasks = moveItem(goal.tasks, from, toIndex).map((task, position) => ({ ...task, position }));
  return { ...goal, tasks };
}
