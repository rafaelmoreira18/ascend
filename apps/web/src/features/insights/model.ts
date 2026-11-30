import type {
  GoalPace,
  InsightsDay,
  InsightsHabitDay,
  InsightsHeatmap,
  InsightsOverview,
  InsightsWheel,
  InsightsWheelArea,
} from '@ascend/contracts';
import { weekdayOf } from '@ascend/domain';

/**
 * What the screen derives from the API's answers before drawing them. The numbers themselves come from
 * the API; these functions only choose, order and reshape, and are tested without a DOM.
 */

/** A rate (0..1) as whole percentage points. */
export const percent = (rate: number | null | undefined): number => Math.round((rate ?? 0) * 100);

export type Trend = 'up' | 'down' | 'flat' | 'none';

/** Direction of a change in a rate. Less than half a point either way reads as "the same". */
export function trendOf(change: number | null): Trend {
  if (change === null) return 'none';
  if (Math.abs(change) < 0.005) return 'flat';
  return change > 0 ? 'up' : 'down';
}

/** A brand-new account: nothing settled, nothing earned. The screen then explains instead of charting zeros. */
export function isBlank(overview: InsightsOverview, heatmap: InsightsHeatmap | undefined): boolean {
  const idle = overview.completion.scheduled === 0 && overview.xp.total === 0 && overview.progress.xp === 0;
  return idle && (heatmap === undefined || (heatmap.totals.activeDays === 0 && heatmap.totals.xp === 0));
}

/** The heatmap's two layers: intensity per day (only days with something expected) and the perfect days. */
export function heatmapLayers(days: readonly InsightsDay[]): {
  values: Map<string, number>;
  perfect: Set<string>;
  byDay: Map<string, InsightsDay>;
} {
  const values = new Map<string, number>();
  const perfect = new Set<string>();
  const byDay = new Map<string, InsightsDay>();
  for (const entry of days) {
    byDay.set(entry.day, entry);
    if (entry.rate !== null) values.set(entry.day, entry.rate);
    if (entry.perfect) perfect.add(entry.day);
  }
  return { values, perfect, byDay };
}

export interface WheelLayer {
  id: string;
  assessedOn: string;
  average: number;
  /** One value per axis; an area the assessment did not rate sits at the centre. */
  values: number[];
  latest: boolean;
}

/** At most this many assessments are overlaid; older ones stay out of the radar but not out of the API. */
export const MAX_WHEEL_LAYERS = 4;

/** The radar's axes (areas rated at least once) and one layer per recent assessment, oldest first. */
export function wheelLayers(wheel: InsightsWheel): { axes: InsightsWheelArea[]; layers: WheelLayer[] } {
  const axes = wheel.areas.filter((area) => area.latestScore !== null || area.firstScore !== null);
  const recent = wheel.assessments.slice(-MAX_WHEEL_LAYERS);
  const layers = recent.map((assessment, index) => {
    const scores = new Map(assessment.scores.map((score) => [score.areaId, score.score]));
    return {
      id: assessment.id,
      assessedOn: assessment.assessedOn,
      average: assessment.average,
      values: axes.map((area) => scores.get(area.id) ?? 0),
      latest: index === recent.length - 1,
    };
  });
  return { axes, layers };
}

/** Areas ordered by how much their score moved since the first assessment, biggest gain first. */
export function areaChanges(wheel: InsightsWheel): InsightsWheelArea[] {
  return wheel.areas.filter((area) => area.change !== null).sort((a, b) => (b.change ?? 0) - (a.change ?? 0));
}

export interface EffortReading {
  /** The area that received the largest share of the effort, if there was any. */
  focus: InsightsWheelArea | null;
  /** The lowest-scored area that received no effort at all: where attention and satisfaction part ways. */
  neglected: InsightsWheelArea | null;
  /** Check-ins and tasks of the period, over every area. */
  total: number;
}

export const effortOf = (area: InsightsWheelArea): number =>
  area.effort.habitCompletions + area.effort.tasksDone;

/** The one-sentence finding of the effort chart. Ties go to the area that comes first on the wheel. */
export function readEffort(wheel: InsightsWheel): EffortReading {
  let focus: InsightsWheelArea | null = null;
  let neglected: InsightsWheelArea | null = null;
  let total = 0;
  for (const area of wheel.areas) {
    const effort = effortOf(area);
    total += effort;
    if (effort > 0 && (focus === null || effort > effortOf(focus))) focus = area;
    if (effort === 0 && area.latestScore !== null) {
      if (neglected === null || area.latestScore < (neglected.latestScore ?? 0)) neglected = area;
    }
  }
  return { focus, neglected: total > 0 ? neglected : null, total };
}

export type PaceTone = 'success' | 'accent' | 'danger' | 'neutral';

/** How a pace is coloured; the label always says it in words as well. */
export function paceTone(pace: GoalPace): PaceTone {
  if (pace === 'ahead' || pace === 'complete') return 'success';
  if (pace === 'on_track') return 'accent';
  if (pace === 'behind' || pace === 'overdue') return 'danger';
  return 'neutral';
}

/**
 * The history strip as calendar rows: weeks from Monday to Sunday, padded with `null` so every day sits
 * under its weekday.
 */
export function calendarRows(history: readonly InsightsHabitDay[]): Array<Array<InsightsHabitDay | null>> {
  const first = history[0];
  if (!first) return [];
  const cells: Array<InsightsHabitDay | null> = Array.from(
    { length: (weekdayOf(first.day) + 6) % 7 },
    () => null,
  );
  cells.push(...history);
  while (cells.length % 7 !== 0) cells.push(null);
  const rows: Array<Array<InsightsHabitDay | null>> = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/** The values a count or timed habit logged, one per day of the period that was not before its start. */
export function valueSeries(history: readonly InsightsHabitDay[]): InsightsHabitDay[] {
  return history.filter((entry) => entry.state !== 'before');
}

/** Weekdays in the order the charts show them: Monday first, like the heatmap rows and the ISO weeks. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
