import type { Day } from './day.js';
import { addDays, daysBetween, eachDay, isoWeekStart } from './day.js';
import type { HabitLogs, StreakHabit } from './habits.js';
import { isScheduledOn, weekCount } from './habits.js';

export const GOAL_STATUSES = ['active', 'achieved', 'archived'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

/** Window of the completion rate shown next to a goal's progress. */
export const GOAL_HABIT_WINDOW_DAYS = 30;

/** Done tasks over total tasks, from 0 to 1; 0 when the goal has no tasks. */
export function goalProgress(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, done / total));
}

/** Days from `today` to the target date: 0 on the day, negative once it has passed, `null` without a date. */
export function daysLeft(targetDate: Day | null | undefined, today: Day): number | null {
  return targetDate ? daysBetween(today, targetDate) : null;
}

export type GoalTransition = 'achieve' | 'archive' | 'reopen';

/**
 * Where a transition takes a goal. `same` means it is already there (repeating a request is harmless);
 * `refused` means the goal must be reopened first.
 */
export function goalTransition(
  status: GoalStatus,
  transition: GoalTransition,
): { to: GoalStatus } | 'same' | 'refused' {
  const target: GoalStatus =
    transition === 'achieve' ? 'achieved' : transition === 'archive' ? 'archived' : 'active';
  if (status === target) return 'same';
  if (transition !== 'reopen' && status !== 'active') return 'refused';
  return { to: target };
}

/**
 * Share of the expected check-ins a habit got in the last `days` days, from 0 to 1, or `null` when
 * nothing was expected yet (a habit created today).
 *
 * It follows the streak rules: only scheduled days count, today (or the current week) is left out while
 * it is still open, and a quit habit holds on every finished day that has no slip.
 */
export function completionRate(
  habit: StreakHabit,
  logs: HabitLogs,
  today: Day,
  days: number = GOAL_HABIT_WINDOW_DAYS,
): number | null {
  const from = addDays(today, -(days - 1));
  let expected = 0;
  let done = 0;

  if (habit.kind === 'weekly') {
    for (let week = isoWeekStart(from); week <= today; week = addDays(week, 7)) {
      if (addDays(week, 6) < habit.startedOn) continue;
      const reached = weekCount(logs, week) >= habit.target;
      // The current week only counts once it is won: it can still be.
      if (addDays(week, 6) >= today && !reached) continue;
      expected += 1;
      if (reached) done += 1;
    }
    return expected === 0 ? null : done / expected;
  }

  for (const day of eachDay(from, today)) {
    if (!isScheduledOn(habit, day)) continue;
    const status = logs.get(day);
    if (day === today && status === undefined) continue;
    expected += 1;
    if (habit.kind === 'quit' ? status !== 'slipped' : status === 'done') done += 1;
  }
  return expected === 0 ? null : done / expected;
}

/** Average of the rates that exist, or `null` when no habit has one. */
export function averageRate(rates: ReadonlyArray<number | null>): number | null {
  const known = rates.filter((rate): rate is number => rate !== null);
  if (known.length === 0) return null;
  return known.reduce((sum, rate) => sum + rate, 0) / known.length;
}

/** A copy of `items` with the element at `from` moved to `to` (both clamped to the list). */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const copy = [...items];
  if (copy.length === 0) return copy;
  const source = Math.min(copy.length - 1, Math.max(0, from));
  const target = Math.min(copy.length - 1, Math.max(0, to));
  const [item] = copy.splice(source, 1);
  copy.splice(target, 0, item as T);
  return copy;
}
