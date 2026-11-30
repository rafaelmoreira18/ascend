import { describe, expect, it } from 'vitest';
import {
  heatLevel,
  heatmapCells,
  heatmapMonths,
  polar,
  polygonPath,
  radarLabel,
  radarPoints,
  ratio,
  ringGeometry,
  ringOffset,
  ringTicks,
  smoothPath,
  sparklinePoints,
} from './math';

describe('ring', () => {
  it('fits the stroke inside the box', () => {
    const ring = ringGeometry(220, 12);
    expect(ring.center).toBe(110);
    expect(ring.radius).toBe(104);
    expect(ring.circumference).toBeCloseTo(2 * Math.PI * 104);
    expect(ringGeometry(220, 12, 10).radius).toBe(94);
  });

  it('turns progress into a dash offset and clamps it', () => {
    expect(ringOffset(0, 100)).toBe(100);
    expect(ringOffset(0.25, 100)).toBe(75);
    expect(ringOffset(1, 100)).toBe(0);
    expect(ringOffset(1.7, 100)).toBe(0);
    expect(ringOffset(-1, 100)).toBe(100);
    expect(ringOffset(Number.NaN, 100)).toBe(100);
  });

  it('computes done/scheduled without dividing by zero', () => {
    expect(ratio(5, 8)).toBe(0.625);
    expect(ratio(0, 0)).toBe(0);
    expect(ratio(9, 8)).toBe(1);
  });

  it('starts at 12 o’clock and runs clockwise', () => {
    expect(polar(100, 100, 50, 0)).toEqual({ x: 100, y: 50 });
    expect(polar(100, 100, 50, 90)).toEqual({ x: 150, y: 100 });
    expect(polar(100, 100, 50, 180)).toEqual({ x: 100, y: 150 });
    expect(polar(100, 100, 50, 270)).toEqual({ x: 50, y: 100 });
  });

  it('lights the bezel ticks that progress has passed', () => {
    const lit = (value: number) => ringTicks(60, value, 100, 90, 95).filter((tick) => tick.lit).length;
    expect(lit(0)).toBe(0);
    expect(lit(0.5)).toBe(30);
    expect(lit(1)).toBe(60);
    expect(ringTicks(60, 0.5, 100, 90, 95)).toHaveLength(60);
  });
});

describe('radar', () => {
  it('places one vertex per axis, scaled by value, first axis up', () => {
    const points = radarPoints([10, 5, 0, 10], 10, 100, 0, 0);
    expect(points).toEqual([
      { x: 0, y: -100 },
      { x: 50, y: 0 },
      { x: 0, y: 0 },
      { x: -100, y: 0 },
    ]);
  });

  it('clamps values outside the scale', () => {
    expect(radarPoints([14, -3], 10, 100, 0, 0)).toEqual([
      { x: 0, y: -100 },
      { x: 0, y: 0 },
    ]);
  });

  it('builds a closed path', () => {
    expect(
      polygonPath([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
      ]),
    ).toBe('M0 0 L10 0 L10 10 Z');
    expect(polygonPath([])).toBe('');
  });

  it('anchors labels away from the web', () => {
    expect(radarLabel(0, 4, 100, 0, 0).anchor).toBe('middle');
    expect(radarLabel(1, 4, 100, 0, 0).anchor).toBe('start');
    expect(radarLabel(3, 4, 100, 0, 0).anchor).toBe('end');
    expect(radarLabel(2, 4, 100, 0, 0).baseline).toBe('hanging');
  });
});

describe('sparkline', () => {
  it('maps the series onto the box, highest value at the top', () => {
    expect(sparklinePoints([0, 10, 5], 100, 40, 0)).toEqual([
      { x: 0, y: 40 },
      { x: 50, y: 0 },
      { x: 100, y: 20 },
    ]);
  });

  it('centres a flat or single-value series', () => {
    expect(sparklinePoints([3, 3], 100, 40, 0).map((point) => point.y)).toEqual([20, 20]);
    expect(sparklinePoints([3], 100, 40, 0)).toEqual([{ x: 50, y: 20 }]);
    expect(sparklinePoints([], 100, 40)).toEqual([]);
  });

  it('draws a curve through every point', () => {
    const path = smoothPath([
      { x: 0, y: 10 },
      { x: 10, y: 0 },
    ]);
    expect(path).toBe('M0 10 C5 10 5 0 10 0');
    expect(smoothPath([])).toBe('');
  });
});

describe('heatmap', () => {
  it('lays days out in ISO-week columns, Monday on the first row', () => {
    // 2026-11-30 is a Monday; 2026-11-25 a Wednesday.
    const cells = heatmapCells('2026-11-25', '2026-12-01');
    expect(cells[0]).toEqual({ day: '2026-11-25', column: 0, row: 2 });
    expect(cells.find((cell) => cell.day === '2026-11-29')).toMatchObject({ column: 0, row: 6 });
    expect(cells.find((cell) => cell.day === '2026-11-30')).toMatchObject({ column: 1, row: 0 });
    expect(cells).toHaveLength(7);
    expect(heatmapCells('2026-12-02', '2026-12-01')).toEqual([]);
  });

  it('covers a leap year day by day', () => {
    expect(heatmapCells('2024-01-01', '2024-12-31')).toHaveLength(366);
  });

  it('buckets intensity into five levels', () => {
    expect([undefined, 0, 0.1, 0.5, 0.9, 1].map(heatLevel)).toEqual([0, 0, 1, 2, 3, 4]);
  });

  it('finds the column where each month label goes', () => {
    const months = heatmapMonths(heatmapCells('2026-11-23', '2026-12-13'));
    expect(months).toEqual([
      { month: '2026-11', column: 0 },
      { month: '2026-12', column: 2 },
    ]);
  });
});
