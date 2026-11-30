/**
 * Common table expression `calendar`: every day of a range for one habit, with what happened on it.
 *
 * `state` is what the history strip draws:
 *   before   the habit had not started
 *   done     the log says done (a check, a held day, the target reached)
 *   slipped  a quit habit that slipped
 *   partial  a count or timed habit below its target
 *   off      not a scheduled weekday, or archived by then; every unchecked day of a weekly habit,
 *            which is judged by the week
 *   pending  today, still open
 *   missed   a scheduled day that ended without being done
 * `counted` says the day enters a completion rate: a scheduled, settled day of a daily habit (the rule
 * of `habit_days`), or any settled day in the life of a weekly habit, where the question is "on which
 * weekdays do the checks happen".
 *
 * Parameters: $1 habit id, $2 first day, $3 last day, $4 today, $5 time zone.
 */
export const HABIT_CALENDAR_CTE = `
  calendar AS (
    SELECT d.day,
           coalesce(l.value, 0) AS value,
           CASE
             WHEN d.day < h.started_on THEN 'before'
             WHEN l.status IN ('done', 'slipped') THEN l.status
             WHEN l.status = 'partial' THEN 'partial'
             WHEN h.kind = 'weekly' OR NOT live.scheduled THEN 'off'
             WHEN d.day >= $4::date THEN 'pending'
             ELSE 'missed'
           END AS state,
           (CASE WHEN h.kind = 'weekly' THEN live.alive ELSE live.scheduled END)
             AND (d.day < $4::date OR coalesce(l.status IN ('done', 'slipped'), false)) AS counted
    FROM habits h
    CROSS JOIN LATERAL (
      SELECT $2::date + step AS day FROM generate_series(0, $3::date - $2::date) AS step
    ) d
    CROSS JOIN LATERAL (
      SELECT alive, alive AND extract(dow FROM d.day)::int = ANY (h.weekdays) AS scheduled
      FROM (
        SELECT d.day >= h.started_on
                 AND (h.archived_at IS NULL OR d.day < (h.archived_at AT TIME ZONE $5)::date) AS alive
      ) life
    ) live
    LEFT JOIN habit_logs l ON l.habit_id = h.id AND l.day = d.day
    WHERE h.id = $1
  )`;
