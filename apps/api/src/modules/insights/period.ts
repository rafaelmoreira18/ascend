import type { Day } from '@ascend/domain';
import { addDays } from '@ascend/domain';

/** The windows the Insights screen can look at, in days ending today. */
export const INSIGHT_PERIODS = [7, 30, 90] as const;
export type InsightPeriod = (typeof INSIGHT_PERIODS)[number];
export const DEFAULT_INSIGHT_PERIOD: InsightPeriod = 30;

/** How far back the perfect-day streak looks, the same horizon Today uses. */
export const STREAK_LOOKBACK_DAYS = 730;

export interface Period {
  /** First and last day, both included. `to` is today in the user's time zone. */
  from: Day;
  to: Day;
  /** First day of the window of the same length that ends the day before `from`. */
  previousFrom: Day;
}

/** The last `days` days ending today, and the equally long window before it that trends compare against. */
export function periodEnding(today: Day, days: number): Period {
  const from = addDays(today, -(days - 1));
  return { from, to: today, previousFrom: addDays(from, -days) };
}

/**
 * The days a heatmap covers: a calendar year cut at today (a year that has not started is empty), or,
 * without a year, the 365 days ending today.
 */
export function heatmapRange(year: number | undefined, today: Day): { from: Day; to: Day } {
  if (year === undefined) return { from: addDays(today, -364), to: today };
  const last = `${year}-12-31`;
  return { from: `${year}-01-01`, to: last < today ? last : today };
}
