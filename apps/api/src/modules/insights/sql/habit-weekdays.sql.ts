import { HABIT_CALENDAR_CTE } from './habit-calendar.cte';

export interface HabitWeekdayRow {
  /** 0 = Sunday. */
  weekday: number;
  scheduled: number;
  done: number;
  rate: number | null;
}

/**
 * Completion of one habit by weekday: always seven rows, Sunday first. A weekday the habit is never
 * scheduled on has nothing expected and a NULL rate, which the chart draws as "day off", not as zero.
 *
 * Parameters: $1 habit id, $2 first day, $3 last day, $4 today, $5 time zone.
 */
export const HABIT_WEEKDAYS_SQL = `
  WITH ${HABIT_CALENDAR_CTE}
  SELECT weekday,
         count(c.day)::int                                    AS scheduled,
         count(c.day) FILTER (WHERE c.state = 'done')::int    AS done,
         round(count(c.day) FILTER (WHERE c.state = 'done')::numeric / nullif(count(c.day), 0), 4)::float8 AS rate
  FROM generate_series(0, 6) AS weekday
  LEFT JOIN calendar c ON c.counted AND extract(dow FROM c.day)::int = weekday
  GROUP BY weekday
  ORDER BY weekday`;
