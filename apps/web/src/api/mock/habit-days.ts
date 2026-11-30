import { eachDay, isScheduledOn } from '@ascend/domain';
import { archivedDay, statusOn } from './ledger';
import type { MockHabit, MockState } from './state';

/**
 * What every completion rate of Insights is made of: the days a habit was expected on and that are
 * settled. The schedule itself is the domain's (`isScheduledOn`); this adds the life of the habit (not
 * after it was archived) and the rule that an open today is not a miss yet.
 */

export const round4 = (value: number): number => Math.round(value * 10_000) / 10_000;
export const ratio = (done: number, scheduled: number): number | null =>
  scheduled > 0 ? round4(done / scheduled) : null;

/** The habit was expected to exist on the day: started, and not archived yet. */
export function alive(state: MockState, habit: MockHabit, day: string): boolean {
  const archived = archivedDay(state, habit);
  return day >= habit.startedOn && (archived === null || day < archived);
}

export interface HabitDayRow {
  day: string;
  habit: MockHabit;
  done: boolean;
}

/**
 * One row per daily habit and day on which it was expected and the day is settled: any past day, and
 * today only once it is done or slipped (what is still open today is not a miss yet).
 */
export function habitDays(state: MockState, from: string, to: string, today: string): HabitDayRow[] {
  const rows: HabitDayRow[] = [];
  for (const habit of state.habits) {
    if (habit.kind === 'weekly') continue;
    for (const day of eachDay(from, to)) {
      if (!alive(state, habit, day) || !isScheduledOn(habit, day)) continue;
      const status = statusOn(state, habit, day);
      if (day >= today && status !== 'done' && status !== 'slipped') continue;
      rows.push({ day, habit, done: status === 'done' });
    }
  }
  return rows;
}

export const tally = (rows: readonly HabitDayRow[]) => ({
  scheduled: rows.length,
  done: rows.filter((row) => row.done).length,
});
