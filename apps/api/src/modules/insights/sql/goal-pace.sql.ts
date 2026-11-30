import type { Day } from '@ascend/domain';
import { HABIT_DAYS_CTE } from './habit-days.cte';

export const GOAL_PACES = [
  'unplanned',
  'complete',
  'open',
  'overdue',
  'ahead',
  'on_track',
  'behind',
] as const;
export type GoalPace = (typeof GOAL_PACES)[number];

/** Progress this far ahead of (or behind) the share of time elapsed stops being "on track". */
export const PACE_TOLERANCE = 0.1;

export interface GoalPaceRow {
  id: string;
  title: string;
  life_area_id: string | null;
  target_date: Day | null;
  started_on: Day;
  tasks_total: number;
  tasks_done: number;
  tasks_done_recently: number;
  progress: number;
  elapsed: number | null;
  days_left: number | null;
  pace: GoalPace;
  projected_on: Day | null;
  habits_linked: number;
  habit_rate: number | null;
}

/**
 * Active goals with their progress and their pace against the target date.
 *
 * - progress: tasks done / tasks (0 without tasks).
 * - elapsed: the share of the time between the day the goal was created and its target date that has
 *   already gone by. The creation instant becomes a day in the user's time zone ($4).
 * - pace: progress compared with elapsed. Within the tolerance ($5) the goal is on track; `overdue` is
 *   a target date in the past, `open` a goal without one, `unplanned` a goal without tasks, `complete`
 *   every task done.
 * - projected_on: the day the last task gets done if tasks keep being completed at the average rate
 *   since the goal started (days so far * tasks / tasks done, kept in whole numbers until the division).
 * - habit_rate: completion of the habits linked to the goal over the days of the range ($1..$2),
 *   from the same `habit_days` the overview uses.
 *
 * Parameters: $1 first day of the habit window, $2 last day, $3 today, $4 time zone, $5 tolerance.
 */
export const GOAL_PACE_SQL = `
  WITH ${HABIT_DAYS_CTE},
  task_counts AS (
    SELECT goal_id,
           count(*)::int                                            AS total,
           count(done_on)::int                                      AS done,
           count(*) FILTER (WHERE done_on BETWEEN $1::date AND $2::date)::int AS done_recently
    FROM goal_tasks
    GROUP BY goal_id
  ),
  linked_habits AS (
    SELECT goal_id, count(*)::int AS habits FROM habits
    WHERE goal_id IS NOT NULL AND archived_at IS NULL
    GROUP BY goal_id
  ),
  habit_rates AS (
    SELECT goal_id, round(count(*) FILTER (WHERE done)::numeric / count(*), 4)::float8 AS rate
    FROM habit_days
    WHERE goal_id IS NOT NULL
    GROUP BY goal_id
  ),
  measured AS (
    SELECT g.id, g.title, g.life_area_id, g.target_date, g.position,
           (g.created_at AT TIME ZONE $4)::date AS started_on,
           coalesce(t.total, 0)         AS tasks_total,
           coalesce(t.done, 0)          AS tasks_done,
           coalesce(t.done_recently, 0) AS tasks_done_recently,
           coalesce(t.done::numeric / nullif(t.total, 0), 0) AS progress
    FROM goals g
    LEFT JOIN task_counts t ON t.goal_id = g.id
    WHERE g.status = 'active'
  ),
  paced AS (
    SELECT m.*,
           CASE
             WHEN m.target_date IS NULL THEN NULL
             WHEN m.target_date <= m.started_on THEN 1
             ELSE least(1, greatest(0, ($3::date - m.started_on)::numeric / (m.target_date - m.started_on)))
           END AS elapsed
    FROM measured m
  )
  SELECT p.id, p.title, p.life_area_id, p.target_date, p.started_on,
         p.tasks_total, p.tasks_done, p.tasks_done_recently,
         round(p.progress, 4)::float8 AS progress,
         round(p.elapsed, 4)::float8  AS elapsed,
         p.target_date - $3::date     AS days_left,
         CASE
           WHEN p.tasks_total = 0 THEN 'unplanned'
           WHEN p.tasks_done = p.tasks_total THEN 'complete'
           WHEN p.target_date IS NULL THEN 'open'
           WHEN p.target_date < $3::date THEN 'overdue'
           WHEN p.progress - p.elapsed >= $5::numeric THEN 'ahead'
           WHEN p.progress - p.elapsed <= -$5::numeric THEN 'behind'
           ELSE 'on_track'
         END AS pace,
         CASE
           WHEN p.tasks_done > 0 AND p.tasks_done < p.tasks_total AND $3::date > p.started_on
             THEN p.started_on + ceil(($3::date - p.started_on) * p.tasks_total::numeric / p.tasks_done)::int
         END AS projected_on,
         coalesce(lh.habits, 0) AS habits_linked,
         hr.rate                AS habit_rate
  FROM paced p
  LEFT JOIN linked_habits lh ON lh.goal_id = p.id
  LEFT JOIN habit_rates hr ON hr.goal_id = p.id
  ORDER BY p.position, p.id`;
