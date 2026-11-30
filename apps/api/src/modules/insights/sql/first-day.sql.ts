import type { Day } from '@ascend/domain';

export interface FirstDayRow {
  first_day: Day | null;
}

/**
 * The earliest day the account has anything on: the start of its oldest habit or its first XP.
 * The heatmap uses it to know how many years there are to look at. No parameters.
 */
export const FIRST_DAY_SQL = `
  SELECT least((SELECT min(started_on) FROM habits), (SELECT min(day) FROM xp_events)) AS first_day`;
