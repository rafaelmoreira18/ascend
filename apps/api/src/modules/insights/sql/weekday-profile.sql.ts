import { HABIT_DAYS_CTE } from './habit-days.cte';

export interface WeekdayProfileRow {
  /** 0 = Sunday, the numbering `habits.weekdays` uses. */
  weekday: number;
  scheduled: number;
  done: number;
  rate: number | null;
  /** 1 is the weekday with the best rate; weekdays with nothing expected rank last. */
  rank: number;
}

/**
 * Completion by weekday over a period: always seven rows, Sunday first, each with the habit-days
 * expected and done on that weekday, the rate, and its rank (a window over the aggregate).
 *
 * Parameters: $1 first day, $2 last day, $3 today, $4 time zone.
 */
export const WEEKDAY_PROFILE_SQL = `
  WITH ${HABIT_DAYS_CTE}
  SELECT weekday,
         count(hd.day)::int                                                         AS scheduled,
         count(hd.day) FILTER (WHERE hd.done)::int                                  AS done,
         round(count(hd.day) FILTER (WHERE hd.done)::numeric / nullif(count(hd.day), 0), 4)::float8 AS rate,
         rank() OVER (
           ORDER BY count(hd.day) FILTER (WHERE hd.done)::numeric / nullif(count(hd.day), 0) DESC NULLS LAST
         )::int                                                                     AS rank
  FROM generate_series(0, 6) AS weekday
  LEFT JOIN habit_days hd ON extract(dow FROM hd.day)::int = weekday
  GROUP BY weekday
  ORDER BY weekday`;
