import { XP, countsTowardDay, progressFor, resolveLog } from '@ascend/domain';
import type { HabitLogInput, Today, TodayHabit } from '@/api/types';

export interface LogOutcome {
  /** The day as it will look once the server has applied the log. */
  today: Today;
  /** The habit after the log. */
  habit: TodayHabit;
  /** XP gained (or given back) by this log, perfect-day bonus included. */
  xpDelta: number;
  /** The habit went from not done to done. */
  completed: boolean;
  /** A quit habit was just marked as slipped. */
  slipped: boolean;
  /** This log made every scheduled habit of the day done. */
  perfectDayGained: boolean;
  leveledUp: boolean;
}

/**
 * Applies a habit log to the cached day exactly as the API will (the rules are the shared ones of
 * `@ascend/domain`), so the screen moves at the speed of the thumb: status, value, streak, the day ring,
 * XP and level. The server's answer replaces this guess when the queue drains.
 *
 * Returns `null` when the input is not valid for the habit's kind; nothing should be sent then.
 */
export function applyLog(today: Today, habitId: string, input: HabitLogInput): LogOutcome | null {
  const before = today.habits.find((habit) => habit.id === habitId);
  if (!before) return null;
  const resolution = resolveLog({ kind: before.kind, target: before.today.target }, input);
  if (!resolution.ok) return null;

  const status = resolution.log?.status ?? 'pending';
  const value = resolution.log?.value ?? 0;
  const wasDone = before.today.status === 'done';
  const isDone = status === 'done';
  const step = Number(isDone) - Number(wasDone);
  const worth = before.xp;
  const weekly = before.kind === 'weekly';

  // A weekly habit earns its XP, and its streak, when the week reaches the target, not on each check.
  const weekBefore = before.today.weekCount ?? 0;
  const weekAfter = Math.max(0, weekBefore + step);
  const earned = weekly
    ? Number(weekAfter >= before.today.target) - Number(weekBefore >= before.today.target)
    : step;

  let current = before.streak.current;
  if (before.kind === 'quit' && status === 'slipped') current = 0;
  else if (weekly || before.today.scheduled) current = Math.max(0, current + earned);

  const habit: TodayHabit = {
    ...before,
    streak: { ...before.streak, current, best: Math.max(before.streak.best, current) },
    today: {
      ...before.today,
      status,
      value,
      xpAwarded: weekly ? before.today.xpAwarded : isDone ? worth : 0,
      ...(weekly ? { weekCount: weekAfter } : {}),
    },
  };
  const habits = today.habits.map((item) => (item.id === habitId ? habit : item));

  const counted = habits.filter((item) => countsTowardDay(item.kind) && item.today.scheduled);
  const done = counted.filter((item) => item.today.status === 'done').length;
  const perfectDay = counted.length > 0 && done === counted.length;
  const perfectStep = Number(perfectDay) - Number(today.summary.perfectDay);

  const xpDelta = earned * worth + perfectStep * XP.perfectDay;
  const progress = progressFor(today.progress.xp + xpDelta);

  return {
    today: {
      ...today,
      habits,
      progress,
      summary: {
        scheduled: counted.length,
        done,
        perfectDay,
        dayStreak: Math.max(0, today.summary.dayStreak + perfectStep),
      },
    },
    habit,
    xpDelta,
    completed: step > 0,
    slipped: status === 'slipped' && before.today.status !== 'slipped',
    perfectDayGained: perfectStep > 0,
    leveledUp: progress.level > today.progress.level,
  };
}
