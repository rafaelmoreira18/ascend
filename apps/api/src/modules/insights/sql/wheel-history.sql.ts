import type { Day } from '@ascend/domain';

export interface WheelHistoryRow {
  assessment_id: string;
  assessed_on: Day;
  /** Mean of the scores of the assessment, over the areas that are still active. */
  average: number;
  life_area_id: string;
  score: number;
  change_since_first: number;
  /** NULL on the first assessment of the area. */
  change_since_previous: number | null;
}

/**
 * Every Life Wheel assessment, oldest first, one row per area, with how far each score has moved.
 *
 * One named window per area, ordered by date, answers both questions without a self-join:
 * first_value() gives the score the area started from and lag() the score of the assessment before.
 * A second window per assessment averages its scores. Archived areas are left out, so the radar and
 * the averages always talk about the wheel as it is today. No parameters.
 */
export const WHEEL_HISTORY_SQL = `
  SELECT a.id                                            AS assessment_id,
         a.assessed_on,
         round(avg(s.score) OVER (PARTITION BY a.id), 2)::float8 AS average,
         s.life_area_id,
         s.score::int                                    AS score,
         (s.score - first_value(s.score) OVER area)::int AS change_since_first,
         (s.score - lag(s.score) OVER area)::int         AS change_since_previous
  FROM wheel_assessments a
  JOIN wheel_scores s ON s.assessment_id = a.id
  JOIN life_areas la ON la.id = s.life_area_id AND la.archived_at IS NULL
  WINDOW area AS (PARTITION BY s.life_area_id ORDER BY a.assessed_on)
  ORDER BY a.assessed_on, la.position, la.id`;
