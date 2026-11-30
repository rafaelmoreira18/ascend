export interface DayStreakRow {
  current: number;
  best: number;
}

/**
 * Current and best run of consecutive perfect days, as a gaps-and-islands problem.
 *
 * 1. `calendar`: every day of the lookback, flagged `perfect` (the ledger has the bonus of that day) and
 *    `expected` (an active daily habit was scheduled on it).
 * 2. `settled`: the days that can affect a run. A day with nothing expected neither breaks nor extends
 *    it, and today does not break it while it is open, so both drop out unless they are perfect.
 * 3. `islands`: a running count of the breaks seen so far numbers the runs; each run is the perfect days
 *    that share a number.
 * The best run is the longest island, the current one is the last.
 *
 * Parameters: $1 first day of the lookback, $2 today.
 */
export const DAY_STREAK_SQL = `
  WITH calendar AS (
    SELECT d.day,
           EXISTS (
             SELECT FROM xp_events x WHERE x.source_type = 'perfect_day' AND x.day = d.day
           ) AS perfect,
           EXISTS (
             SELECT FROM habits h
             WHERE h.archived_at IS NULL AND h.kind <> 'weekly'
               AND d.day >= h.started_on AND extract(dow FROM d.day)::int = ANY (h.weekdays)
           ) AS expected
    FROM (SELECT $1::date + step AS day FROM generate_series(0, $2::date - $1::date) AS step) d
  ),
  settled AS (
    SELECT day, perfect FROM calendar WHERE perfect OR (expected AND day < $2::date)
  ),
  islands AS (
    SELECT perfect, count(*) FILTER (WHERE NOT perfect) OVER (ORDER BY day) AS island
    FROM settled
  ),
  runs AS (
    SELECT island, count(*) FILTER (WHERE perfect)::int AS length FROM islands GROUP BY island
  )
  SELECT coalesce((SELECT length FROM runs ORDER BY island DESC LIMIT 1), 0) AS current,
         coalesce((SELECT max(length) FROM runs), 0)                         AS best`;
