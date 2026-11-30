import { HABIT_DAYS_CTE } from './habit-days.cte';

export interface PeriodSummaryRow {
  scheduled: number;
  done: number;
  previous_scheduled: number;
  previous_done: number;
  xp: number;
  previous_xp: number;
  perfect_days: number;
  previous_perfect_days: number;
}

/**
 * The totals of a period next to the totals of the period right before it, in one pass over each table:
 * habit-days expected and done (the completion rate and its trend), XP earned, and perfect days.
 * Both windows are read at once and told apart with FILTER, so the trend costs no second query.
 *
 * Parameters: $1 first day of the previous period, $2 last day, $3 today, $4 time zone,
 * $5 first day of the current period.
 */
export const PERIOD_SUMMARY_SQL = `
  WITH ${HABIT_DAYS_CTE},
  completion AS (
    SELECT count(*) FILTER (WHERE day >= $5::date)::int          AS scheduled,
           count(*) FILTER (WHERE day >= $5::date AND done)::int AS done,
           count(*) FILTER (WHERE day < $5::date)::int           AS previous_scheduled,
           count(*) FILTER (WHERE day < $5::date AND done)::int  AS previous_done
    FROM habit_days
  ),
  ledger AS (
    SELECT coalesce(sum(amount) FILTER (WHERE day >= $5::date), 0)::int               AS xp,
           coalesce(sum(amount) FILTER (WHERE day < $5::date), 0)::int                AS previous_xp,
           count(*) FILTER (WHERE source_type = 'perfect_day' AND day >= $5::date)::int AS perfect_days,
           count(*) FILTER (WHERE source_type = 'perfect_day' AND day < $5::date)::int  AS previous_perfect_days
    FROM xp_events
    WHERE day BETWEEN $1::date AND $2::date
  )
  SELECT * FROM completion CROSS JOIN ledger`;
