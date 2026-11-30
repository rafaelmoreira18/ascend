import type { Day } from '@ascend/domain';
import { HABIT_CALENDAR_CTE } from './habit-calendar.cte';

export const HABIT_DAY_STATES = ['before', 'done', 'slipped', 'partial', 'off', 'pending', 'missed'] as const;
export type HabitDayState = (typeof HABIT_DAY_STATES)[number];

export interface HabitHistoryRow {
  day: Day;
  state: HabitDayState;
  value: number;
}

/**
 * The history strip of one habit: one row per day of the range, oldest first, with the state of the day
 * and the value logged (count or minutes; 1 for a check). See `habit-calendar.cte.ts` for the states.
 *
 * Parameters: $1 habit id, $2 first day, $3 last day, $4 today, $5 time zone.
 */
export const HABIT_HISTORY_SQL = `
  WITH ${HABIT_CALENDAR_CTE}
  SELECT day, state, value FROM calendar ORDER BY day`;
