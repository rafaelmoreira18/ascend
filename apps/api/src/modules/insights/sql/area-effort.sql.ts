export interface AreaEffortRow {
  id: string;
  key: string;
  name: string;
  color: string;
  icon: string;
  habit_completions: number;
  tasks_done: number;
  /** This area's part of all the effort of the period, 0..1; 0 when there was none anywhere. */
  share: number;
}

/**
 * Where the effort of a period went: per active life area, the habit check-ins done and the goal tasks
 * completed, and the area's share of the whole (a window over the grouped rows).
 *
 * Each source is aggregated on its own before the join, so check-ins and tasks never multiply each
 * other. A habit without an area of its own counts for the area of its goal. Areas with no effort come
 * back with zeros: an untouched area is exactly what this is meant to show next to its wheel score.
 *
 * Parameters: $1 first day, $2 last day.
 */
export const AREA_EFFORT_SQL = `
  WITH check_ins AS (
    SELECT coalesce(h.life_area_id, g.life_area_id) AS life_area_id, count(*)::int AS total
    FROM habit_logs l
    JOIN habits h ON h.id = l.habit_id
    LEFT JOIN goals g ON g.id = h.goal_id
    WHERE l.status = 'done' AND l.day BETWEEN $1::date AND $2::date
    GROUP BY 1
  ),
  tasks AS (
    SELECT g.life_area_id, count(*)::int AS total
    FROM goal_tasks t
    JOIN goals g ON g.id = t.goal_id
    WHERE t.done_on BETWEEN $1::date AND $2::date
    GROUP BY 1
  )
  SELECT la.id, la.key, la.name, la.color, la.icon,
         coalesce(c.total, 0) AS habit_completions,
         coalesce(t.total, 0) AS tasks_done,
         coalesce(round(
           (coalesce(c.total, 0) + coalesce(t.total, 0))::numeric
             / nullif(sum(coalesce(c.total, 0) + coalesce(t.total, 0)) OVER (), 0),
           4), 0)::float8 AS share
  FROM life_areas la
  LEFT JOIN check_ins c ON c.life_area_id = la.id
  LEFT JOIN tasks t ON t.life_area_id = la.id
  WHERE la.archived_at IS NULL
  ORDER BY la.position, la.id`;
