/**
 * Geometry of the hand-drawn charts, kept apart from the components so it can be tested without a DOM.
 * Angles are in degrees, measured clockwise from 12 o'clock, which is how a ring or a wheel is read.
 */
import { addDays, dayNumber, weekdayOf, type Day } from '@ascend/domain';

export interface Point {
  x: number;
  y: number;
}

export function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

const round = (value: number) => Math.round(value * 100) / 100;

export function polar(cx: number, cy: number, radius: number, angle: number): Point {
  const radians = ((angle - 90) * Math.PI) / 180;
  return { x: round(cx + radius * Math.cos(radians)), y: round(cy + radius * Math.sin(radians)) };
}

// ---------------------------------------------------------------------------------------------------
// Ring

export interface RingGeometry {
  center: number;
  radius: number;
  circumference: number;
}

/** The stroke is centred on the radius, so the ring touches the box edge minus `inset`. */
export function ringGeometry(size: number, stroke: number, inset = 0): RingGeometry {
  const radius = (size - stroke) / 2 - inset;
  return { center: size / 2, radius, circumference: 2 * Math.PI * radius };
}

/** `stroke-dashoffset` that leaves `value` (0..1) of the circle drawn. */
export function ringOffset(value: number, circumference: number): number {
  return circumference * (1 - clamp01(value));
}

export function ratio(done: number, total: number): number {
  return total > 0 ? clamp01(done / total) : 0;
}

/** Bezel ticks: `count` short radial lines; `lit` says whether progress has reached each one. */
export function ringTicks(
  count: number,
  value: number,
  center: number,
  inner: number,
  outer: number,
): Array<{ from: Point; to: Point; lit: boolean }> {
  const reached = clamp01(value) * count;
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * 360;
    return {
      from: polar(center, center, inner, angle),
      to: polar(center, center, outer, angle),
      lit: reached > 0 && index <= reached - 0.5,
    };
  });
}

// ---------------------------------------------------------------------------------------------------
// Radar

/** One vertex per axis, the first at 12 o'clock, then clockwise. Values outside `0..max` are clamped. */
export function radarPoints(
  values: readonly number[],
  max: number,
  radius: number,
  cx: number,
  cy: number,
): Point[] {
  const count = values.length;
  return values.map((value, index) =>
    polar(cx, cy, radius * clamp01(max > 0 ? value / max : 0), (index / count) * 360),
  );
}

export function polygonPath(points: readonly Point[]): string {
  if (points.length === 0) return '';
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x} ${point.y}`).join(' ') + ' Z';
}

/** Where an axis label sits and how it is anchored so it never runs into the web. */
export function radarLabel(index: number, count: number, radius: number, cx: number, cy: number) {
  const angle = (index / count) * 360;
  const point = polar(cx, cy, radius, angle);
  const anchor: 'start' | 'middle' | 'end' =
    Math.abs(point.x - cx) < radius * 0.12 ? 'middle' : point.x > cx ? 'start' : 'end';
  const baseline: 'auto' | 'middle' | 'hanging' =
    Math.abs(point.y - cy) < radius * 0.5 ? 'middle' : point.y > cy ? 'hanging' : 'auto';
  return { ...point, anchor, baseline };
}

// ---------------------------------------------------------------------------------------------------
// Sparkline

/** Maps a series onto a box, highest value at the top. A flat series sits on the middle line. */
export function sparklinePoints(values: readonly number[], width: number, height: number, pad = 2): Point[] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  return values.map((value, index) => ({
    x: round(pad + (values.length === 1 ? innerW / 2 : (index / (values.length - 1)) * innerW)),
    y: round(pad + (span === 0 ? innerH / 2 : (1 - (value - min) / span) * innerH)),
  }));
}

/** A smooth line through the points (horizontal control handles, so it never overshoots a value). */
export function smoothPath(points: readonly Point[]): string {
  const first = points[0];
  if (!first) return '';
  let d = `M${first.x} ${first.y}`;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1] as Point;
    const next = points[i] as Point;
    const mid = round((prev.x + next.x) / 2);
    d += ` C${mid} ${prev.y} ${mid} ${next.y} ${next.x} ${next.y}`;
  }
  return d;
}

// ---------------------------------------------------------------------------------------------------
// Heatmap

export interface HeatCell {
  day: Day;
  /** Week column, 0 at the left. */
  column: number;
  /** 0 = Monday ... 6 = Sunday (ISO weeks, like the weekly habits). */
  row: number;
}

/** Calendar grid from `from` to `to` (both included), one column per ISO week. */
export function heatmapCells(from: Day, to: Day): HeatCell[] {
  const cells: HeatCell[] = [];
  if (dayNumber(to) < dayNumber(from)) return cells;
  const firstRow = (weekdayOf(from) + 6) % 7;
  const total = dayNumber(to) - dayNumber(from);
  for (let i = 0; i <= total; i += 1) {
    const slot = firstRow + i;
    cells.push({ day: addDays(from, i), column: Math.floor(slot / 7), row: slot % 7 });
  }
  return cells;
}

/** Bucket of a 0..1 intensity: 0 is "nothing", 1-4 are the four steps of the scale. */
export function heatLevel(value: number | undefined): 0 | 1 | 2 | 3 | 4 {
  if (value === undefined || !(value > 0)) return 0;
  if (value < 0.34) return 1;
  if (value < 0.67) return 2;
  if (value < 1) return 3;
  return 4;
}

/** Column of the first cell of each month, for the labels above the grid. */
export function heatmapMonths(cells: readonly HeatCell[]): Array<{ month: string; column: number }> {
  const months: Array<{ month: string; column: number }> = [];
  let last = '';
  for (const cell of cells) {
    const month = cell.day.slice(0, 7);
    if (month !== last) {
      last = month;
      // A month that starts mid-column is labelled on the next full column.
      months.push({ month, column: cell.row === 0 || months.length === 0 ? cell.column : cell.column + 1 });
    }
  }
  return months;
}
