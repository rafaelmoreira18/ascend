/**
 * Geometry of the charts that plot a series against a scale (area chart, bar list, selectable heatmap).
 * Like `math.ts`, it has no DOM in it, so it is tested as plain functions.
 */
import { addDays, dayNumber, type Day } from '@ascend/domain';
import { clamp01, type Point } from './math';

const round = (value: number) => Math.round(value * 100) / 100;

/** The smallest "round" number (1, 2, 2.5 or 5 times a power of ten) that is not below `value`. */
export function niceCeiling(value: number): number {
  if (!(value > 0)) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * magnitude >= value) return step * magnitude;
  }
  return 10 * magnitude;
}

export interface AreaGeometry {
  /** One point per value, left to right. */
  points: Point[];
  /** Top of the scale: a round number at or above the highest value. */
  max: number;
  /** Horizontal guides, bottom to top: the value and where it sits. */
  guides: Array<{ value: number; y: number }>;
  /** y of the zero line. */
  baseline: number;
}

export interface Box {
  width: number;
  height: number;
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Places a series that starts at zero inside a box. A single value sits in the middle of the width. */
export function areaGeometry(values: readonly number[], box: Box): AreaGeometry {
  const innerW = Math.max(0, box.width - box.left - box.right);
  const innerH = Math.max(0, box.height - box.top - box.bottom);
  const baseline = box.top + innerH;
  const max = niceCeiling(Math.max(0, ...values));
  const points = values.map((value, index) => ({
    x: round(box.left + (values.length === 1 ? innerW / 2 : (index / (values.length - 1)) * innerW)),
    y: round(baseline - clamp01(value / max) * innerH),
  }));
  const guides = [0, 0.5, 1].map((share) => ({ value: max * share, y: round(baseline - share * innerH) }));
  return { points, max, guides, baseline };
}

/** Index of the point closest to a horizontal position; -1 for an empty series. */
export function nearestIndex(points: readonly Point[], x: number): number {
  let best = -1;
  let distance = Infinity;
  points.forEach((point, index) => {
    const gap = Math.abs(point.x - x);
    if (gap < distance) {
      distance = gap;
      best = index;
    }
  });
  return best;
}

/** Up to `count` indexes spread evenly over a series, always with the first and the last. */
export function tickIndexes(length: number, count: number): number[] {
  if (length <= 0) return [];
  if (length <= count) return Array.from({ length }, (_, index) => index);
  const ticks = new Set<number>();
  for (let i = 0; i < count; i += 1) ticks.add(Math.round((i / (count - 1)) * (length - 1)));
  return [...ticks];
}

/** Width of a bar as a share of the track, 0..1. An empty scale draws nothing. */
export function barShare(value: number, max: number): number {
  return max > 0 ? clamp01(value / max) : 0;
}

/** The day a keyboard step lands on inside a calendar grid, kept between `from` and `to`. */
export function stepDay(day: Day, key: string, from: Day, to: Day): Day {
  const delta =
    key === 'ArrowLeft'
      ? -7
      : key === 'ArrowRight'
        ? 7
        : key === 'ArrowUp'
          ? -1
          : key === 'ArrowDown'
            ? 1
            : 0;
  const next = addDays(day, delta);
  if (dayNumber(next) < dayNumber(from)) return from;
  if (dayNumber(next) > dayNumber(to)) return to;
  return next;
}
