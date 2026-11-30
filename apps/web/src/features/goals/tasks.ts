import type { Task } from '@ascend/contracts';
import { addDays, daysLeft } from '@ascend/domain';

export type DueTone = 'neutral' | 'accent' | 'danger' | 'success';

export interface DueLabel {
  /** Key under `goals:tasks.due`. */
  key: 'done' | 'overdue' | 'today' | 'tomorrow' | 'on';
  tone: DueTone;
  /** The day the label mentions, to be formatted by the caller. */
  day: string | null;
}

/** What the line under a task says about its date: done on, overdue since, today, tomorrow or a date. */
export function dueLabel(task: Pick<Task, 'dueOn' | 'doneOn'>, today: string): DueLabel | null {
  if (task.doneOn) return { key: 'done', tone: 'success', day: task.doneOn };
  if (!task.dueOn) return null;
  if (task.dueOn < today) return { key: 'overdue', tone: 'danger', day: task.dueOn };
  if (task.dueOn === today) return { key: 'today', tone: 'accent', day: null };
  if (task.dueOn === addDays(today, 1)) return { key: 'tomorrow', tone: 'neutral', day: null };
  return { key: 'on', tone: 'neutral', day: task.dueOn };
}

export interface DeadlineLabel {
  /** Key under `goals:card`. */
  key: 'daysLeft' | 'dueToday' | 'daysLate';
  count: number;
  tone: 'neutral' | 'xp' | 'danger';
}

/** The chip of a goal's target date: days left (urgent in the last week), today, or days late. */
export function deadlineLabel(targetDate: string | null, today: string): DeadlineLabel | null {
  const left = daysLeft(targetDate, today);
  if (left === null) return null;
  if (left < 0) return { key: 'daysLate', count: -left, tone: 'danger' };
  if (left === 0) return { key: 'dueToday', count: 0, tone: 'xp' };
  return { key: 'daysLeft', count: left, tone: left <= 7 ? 'xp' : 'neutral' };
}

export type DueChoice = 'none' | 'today' | 'tomorrow' | 'date';

export function dueOf(choice: DueChoice, today: string, picked: string): string | null {
  if (choice === 'today') return today;
  if (choice === 'tomorrow') return addDays(today, 1);
  if (choice === 'date') return picked || null;
  return null;
}
