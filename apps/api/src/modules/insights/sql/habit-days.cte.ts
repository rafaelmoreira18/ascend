/**
 * Common table expressions shared by the queries that judge days: `days` and `habit_days`.
 *
 * `habit_days` has one row per habit and day on which the habit was expected and the day is settled:
 * - expected: a daily kind (weekly habits are judged by the week), on one of its weekdays, from the day
 *   it started until the day before it was archived. A day off is not a row, so it is never a miss.
 * - settled: any past day, and today only once it is done or slipped. What is still open today is not a
 *   miss yet, the same way it does not break a streak.
 * `done` is the rule of the day ring: the log says `done`.
 *
 * The range is repeated on the join to `habit_logs` on purpose: it is redundant for the result, and it
 * lets the planner bound the scan of the (user_id, day) index when it reads the logs once and hashes them.
 *
 * Days are calendar dates in the user's time zone, which is how they are stored; the series is built
 * with integer offsets so no timestamp (and no session time zone) takes part. The only instant read is
 * `archived_at`, converted to the user's local date with $4.
 *
 * Parameters: $1 first day, $2 last day, $3 today, $4 the user's time zone.
 */
export const HABIT_DAYS_CTE = `
  days AS (
    SELECT $1::date + step AS day
    FROM generate_series(0, $2::date - $1::date) AS step
  ),
  habit_days AS (
    SELECT d.day, h.id AS habit_id, h.goal_id, coalesce(l.status = 'done', false) AS done
    FROM days d
    JOIN habits h
      ON h.kind <> 'weekly'
     AND d.day >= h.started_on
     AND (h.archived_at IS NULL OR d.day < (h.archived_at AT TIME ZONE $4)::date)
     AND extract(dow FROM d.day)::int = ANY (h.weekdays)
    LEFT JOIN habit_logs l
      ON l.habit_id = h.id AND l.day = d.day AND l.day BETWEEN $1::date AND $2::date
    WHERE d.day < $3::date OR l.status IN ('done', 'slipped')
  )`;
