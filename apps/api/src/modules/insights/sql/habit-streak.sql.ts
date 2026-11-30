export interface HabitStreakRow {
  current: number;
  best: number;
}

/**
 * Current and best streak of one habit, with the rules of `computeStreak` in `@ascend/domain` written
 * as a gaps-and-islands query (the e2e suite checks the two agree on every demo habit).
 *
 * `steps` turns the life of the habit into a sequence of outcomes:
 * - daily kinds, one step per day: a `hit` on a scheduled day done (for quit: any scheduled day without
 *   a slip, answered or not), a `break` on a scheduled day that ended otherwise, and for quit a `break`
 *   on any slip, scheduled or not. Days off produce no step, and neither does today while it is open.
 * - weekly, one step per ISO week: a `hit` when the checks of the week reach the target, a `break`
 *   otherwise; the current week produces no step until it is met.
 * `islands` numbers the runs with a running count of breaks, `runs` measures them: the best streak is
 * the longest run and the current one is the last.
 *
 * Parameters: $1 habit id, $2 today.
 */
export const HABIT_STREAK_SQL = `
  WITH habit AS (
    SELECT id, kind, target, weekdays, started_on FROM habits WHERE id = $1
  ),
  daily_steps AS (
    SELECT d.day AS at,
           CASE
             WHEN h.kind = 'quit' AND l.status = 'slipped' THEN 'break'
             WHEN NOT extract(dow FROM d.day)::int = ANY (h.weekdays) THEN NULL
             WHEN d.day = $2::date AND l.status IS DISTINCT FROM 'done' THEN NULL
             WHEN h.kind = 'quit' OR l.status = 'done' THEN 'hit'
             ELSE 'break'
           END AS outcome
    FROM habit h
    CROSS JOIN LATERAL (
      SELECT h.started_on + step AS day FROM generate_series(0, $2::date - h.started_on) AS step
    ) d
    LEFT JOIN habit_logs l ON l.habit_id = h.id AND l.day = d.day
    WHERE h.kind <> 'weekly'
  ),
  weekly_steps AS (
    SELECT w.week AS at,
           CASE
             WHEN checks.count >= h.target THEN 'hit'
             WHEN w.week = date_trunc('week', $2::date::timestamp)::date THEN NULL
             ELSE 'break'
           END AS outcome
    FROM habit h
    CROSS JOIN LATERAL (
      SELECT week::date AS week
      FROM generate_series(
        date_trunc('week', h.started_on::timestamp), date_trunc('week', $2::date::timestamp), interval '7 days'
      ) AS week
    ) w
    CROSS JOIN LATERAL (
      SELECT count(*) AS count
      FROM habit_logs l
      WHERE l.habit_id = h.id AND l.status = 'done' AND l.day BETWEEN w.week AND w.week + 6
    ) checks
    WHERE h.kind = 'weekly'
  ),
  steps AS (
    SELECT at, outcome FROM daily_steps WHERE outcome IS NOT NULL
    UNION ALL
    SELECT at, outcome FROM weekly_steps WHERE outcome IS NOT NULL
  ),
  islands AS (
    SELECT outcome, count(*) FILTER (WHERE outcome = 'break') OVER (ORDER BY at) AS island FROM steps
  ),
  runs AS (
    SELECT island, count(*) FILTER (WHERE outcome = 'hit')::int AS length FROM islands GROUP BY island
  )
  SELECT coalesce((SELECT length FROM runs ORDER BY island DESC LIMIT 1), 0) AS current,
         coalesce((SELECT max(length) FROM runs), 0)                         AS best`;
