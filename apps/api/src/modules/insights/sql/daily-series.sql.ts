import type { Day } from '@ascend/domain';
import { HABIT_DAYS_CTE } from './habit-days.cte';

export interface DailySeriesRow {
  day: Day;
  scheduled: number;
  done: number;
  rate: number | null;
  xp: number;
  perfect: boolean;
}

/**
 * One row per calendar day of a range, with no gaps: habits expected and done, the share done (NULL on a
 * day with nothing expected, which is different from 0), the XP earned and whether the day was perfect.
 * It feeds the XP chart of the overview and, over a year, the heatmap.
 *
 * The day series drives the query and the two aggregates are joined to it, so a day without logs or
 * without XP still comes back, as zeros.
 *
 * Parameters: $1 first day, $2 last day, $3 today, $4 time zone.
 */
export const DAILY_SERIES_SQL = `
  WITH ${HABIT_DAYS_CTE},
  completion AS (
    SELECT day, count(*)::int AS scheduled, count(*) FILTER (WHERE done)::int AS done
    FROM habit_days
    GROUP BY day
  ),
  ledger AS (
    SELECT day, sum(amount)::int AS xp, bool_or(source_type = 'perfect_day') AS perfect
    FROM xp_events
    WHERE day BETWEEN $1::date AND $2::date
    GROUP BY day
  )
  SELECT d.day,
         coalesce(c.scheduled, 0)                              AS scheduled,
         coalesce(c.done, 0)                                   AS done,
         round(c.done::numeric / c.scheduled, 4)::float8       AS rate,
         coalesce(x.xp, 0)                                     AS xp,
         coalesce(x.perfect, false)                            AS perfect
  FROM days d
  LEFT JOIN completion c ON c.day = d.day
  LEFT JOIN ledger x ON x.day = d.day
  ORDER BY d.day`;
