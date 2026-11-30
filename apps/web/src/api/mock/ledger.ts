import {
  XP,
  computeStreak,
  dayOf,
  eachDay,
  isoWeekStart,
  addDays,
  progressFor,
  recentDays,
  summarizeDay,
  weekCount,
  weeklyAwardDay,
  type DayStatus,
  type LogStatus,
} from '@ascend/domain';
import type { Habit, Progress } from '@ascend/contracts';
import type { MockHabit, MockState } from './state';

/**
 * What the real API keeps in its XP ledger, derived here from the rows: every read recomputes it, so
 * Today, Goals, the morning session and Insights can never disagree about a day or about the level.
 * The rules themselves (streaks, perfect days, weekly awards, levels) are the ones of `@ascend/domain`.
 */

export const logsOf = (state: MockState, habit: MockHabit) =>
  new Map<string, LogStatus>(
    Object.entries(state.logs[habit.id] ?? {}).map(([day, log]) => [day, log.status]),
  );

export const statusOn = (state: MockState, habit: MockHabit, day: string): DayStatus =>
  state.logs[habit.id]?.[day]?.status ?? 'pending';

export const activeHabits = (state: MockState): MockHabit[] =>
  state.habits.filter((habit) => !habit.archivedAt).sort((a, b) => a.position - b.position);

/** The user's day an instant fell on. */
export const localDay = (state: MockState, instant: string): string =>
  dayOf(new Date(instant), state.me?.timezone ?? 'UTC');

export function perfectDays(state: MockState, today: string): Set<string> {
  const habits = activeHabits(state);
  const first = habits.reduce((min, habit) => (habit.startedOn < min ? habit.startedOn : min), today);
  const perfect = new Set<string>();
  for (const day of eachDay(first, today)) {
    const summary = summarizeDay(
      habits.map((habit) => ({ habit, status: statusOn(state, habit, day) })),
      day,
    );
    if (summary.perfectDay) perfect.add(day);
  }
  return perfect;
}

/** XP earned on each day, from every source: the ledger of the real API, grouped by day. */
export function xpByDay(state: MockState, today: string): Map<string, number> {
  const ledger = new Map<string, number>();
  const award = (day: string | null, amount: number) => {
    if (day && amount) ledger.set(day, (ledger.get(day) ?? 0) + amount);
  };

  for (const day of perfectDays(state, today)) award(day, XP.perfectDay);
  for (const habit of state.habits) {
    const logs = logsOf(state, habit);
    if (habit.kind === 'weekly') {
      // One award per ISO week that reached the target, on the day of the check that reached it.
      const weeks = new Set([...logs.keys()].map((day) => isoWeekStart(day)));
      for (const week of weeks) award(weeklyAwardDay(logs, week, habit.target), habit.xp);
    } else {
      for (const [day, status] of logs) if (status === 'done') award(day, habit.xp);
    }
  }
  for (const task of state.tasks) award(task.doneOn, XP.task);
  for (const assessment of state.assessments) award(assessment.day, XP.wheel);
  for (const goal of state.goals) if (goal.status === 'achieved') award(goal.achievedOn, XP.goalAchieved);
  for (const session of Object.values(state.morning)) if (session.completedAt) award(session.day, XP.morning);
  return ledger;
}

export function totalXp(state: MockState, today: string): number {
  let xp = state.otherXp;
  for (const amount of xpByDay(state, today).values()) xp += amount;
  return xp;
}

export const progressOf = (state: MockState, today: string): Progress => progressFor(totalXp(state, today));

/** The row plus everything the API computes from its logs. A new computed field of `Habit` is added here. */
export function toHabit(state: MockState, habit: MockHabit, today: string): Habit {
  const logs = logsOf(state, habit);
  return { ...habit, streak: computeStreak(habit, logs, today), recentDays: recentDays(habit, logs, today) };
}

/** XP in the ledger for one habit on one day (for a weekly habit, in the ISO week of the day). */
export function habitXpOn(state: MockState, habit: MockHabit, day: string): number {
  if (habit.kind === 'weekly') {
    return weekCount(logsOf(state, habit), day) >= habit.target ? habit.xp : 0;
  }
  return statusOn(state, habit, day) === 'done' ? habit.xp : 0;
}

/** The day a habit stopped being expected, or `null` while it is live. */
export const archivedDay = (state: MockState, habit: MockHabit): string | null =>
  habit.archivedAt ? localDay(state, habit.archivedAt) : null;

export const lastDays = (today: string, days: number): string => addDays(today, -(days - 1));
