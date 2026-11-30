import type { HabitKind } from '@ascend/domain';
import { HABIT_DAYS_CTE } from './habit-days.cte';

export interface HabitRankingRow {
  id: string;
  name: string;
  icon: string;
  kind: HabitKind;
  life_area_id: string | null;
  scheduled: number;
  done: number;
  rate: number | null;
  /** 1 is the best rate of the period; NULL when the habit had nothing to be judged by. */
  rank: number | null;
}

/**
 * Every habit with its completion in the period, ranked from the best rate to the weakest.
 *
 * Daily kinds are counted in days (`habit_days`). Weekly habits are counted in ISO weeks (`habit_weeks`):
 * a week counts once it has closed inside the period, and the current week only counts once its target
 * is met, so an open week is not a miss. The two are stacked with UNION ALL and ranked together by
 * row_number(); ties go to the habit with more to be judged by, then to its position in the list.
 * Habits with nothing expected in the period still come back (unranked), so the screen can list them.
 *
 * Parameters: $1 first day, $2 last day, $3 today, $4 time zone.
 */
export const HABIT_RANKING_SQL = `
  WITH ${HABIT_DAYS_CTE},
  weeks AS (
    SELECT week::date AS week
    FROM generate_series(
      date_trunc('week', $1::date::timestamp), date_trunc('week', $3::date::timestamp), interval '7 days'
    ) AS week
  ),
  habit_weeks AS (
    SELECT h.id AS habit_id, checks.count >= h.target AS met
    FROM weeks w
    JOIN habits h
      ON h.kind = 'weekly'
     AND w.week + 6 >= h.started_on
     AND (h.archived_at IS NULL OR w.week + 6 < (h.archived_at AT TIME ZONE $4)::date)
    CROSS JOIN LATERAL (
      SELECT count(*) AS count
      FROM habit_logs l
      WHERE l.habit_id = h.id AND l.status = 'done' AND l.day BETWEEN w.week AND w.week + 6
    ) checks
    WHERE (w.week + 6 >= $1::date AND w.week + 6 < $3::date)
       OR (w.week + 6 >= $3::date AND checks.count >= h.target)
  ),
  scored AS (
    SELECT habit_id, count(*)::int AS scheduled, count(*) FILTER (WHERE done)::int AS done
    FROM habit_days GROUP BY habit_id
    UNION ALL
    SELECT habit_id, count(*)::int, count(*) FILTER (WHERE met)::int
    FROM habit_weeks GROUP BY habit_id
  )
  SELECT h.id, h.name, h.icon, h.kind, h.life_area_id,
         coalesce(s.scheduled, 0)                          AS scheduled,
         coalesce(s.done, 0)                               AS done,
         round(s.done::numeric / s.scheduled, 4)::float8   AS rate,
         CASE WHEN s.habit_id IS NOT NULL THEN
           row_number() OVER (
             PARTITION BY s.habit_id IS NOT NULL
             ORDER BY s.done::numeric / s.scheduled DESC, s.scheduled DESC, h.position, h.id
           )::int
         END                                               AS rank
  FROM habits h
  LEFT JOIN scored s ON s.habit_id = h.id
  WHERE h.archived_at IS NULL OR s.habit_id IS NOT NULL
  ORDER BY rank NULLS LAST, h.position, h.id`;
