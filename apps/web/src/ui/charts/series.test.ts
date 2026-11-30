import { describe, expect, it } from 'vitest';
import { areaGeometry, barShare, nearestIndex, niceCeiling, stepDay, tickIndexes } from './series';

const box = { width: 300, height: 120, top: 10, right: 0, bottom: 20, left: 0 };

describe('niceCeiling', () => {
  it('rounds up to 1, 2, 2.5 or 5 times a power of ten', () => {
    expect([0, 1, 7, 12, 23, 65, 155, 260, 1000].map(niceCeiling)).toEqual([
      1, 1, 10, 20, 25, 100, 200, 500, 1000,
    ]);
  });
});

describe('areaGeometry', () => {
  it('spreads the points over the width and scales them from the baseline', () => {
    const { points, max, baseline, guides } = areaGeometry([0, 50, 100], box);
    expect(max).toBe(100);
    expect(baseline).toBe(100);
    expect(points).toEqual([
      { x: 0, y: 100 },
      { x: 150, y: 55 },
      { x: 300, y: 10 },
    ]);
    expect(guides).toEqual([
      { value: 0, y: 100 },
      { value: 50, y: 55 },
      { value: 100, y: 10 },
    ]);
  });

  it('keeps a series of zeros on the baseline and centres a single value', () => {
    expect(areaGeometry([0, 0], box).points.map((point) => point.y)).toEqual([100, 100]);
    expect(areaGeometry([4], box).points[0]?.x).toBe(150);
    expect(areaGeometry([], box).points).toEqual([]);
  });
});

describe('nearestIndex', () => {
  it('finds the point closest to a position', () => {
    const { points } = areaGeometry([1, 2, 3, 4], box);
    expect(nearestIndex(points, -20)).toBe(0);
    expect(nearestIndex(points, 149)).toBe(1);
    expect(nearestIndex(points, 151)).toBe(2);
    expect(nearestIndex(points, 900)).toBe(3);
    expect(nearestIndex([], 10)).toBe(-1);
  });
});

describe('tickIndexes', () => {
  it('always labels the first and the last point', () => {
    expect(tickIndexes(30, 4)).toEqual([0, 10, 19, 29]);
    expect(tickIndexes(7, 7)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(tickIndexes(3, 5)).toEqual([0, 1, 2]);
    expect(tickIndexes(0, 4)).toEqual([]);
  });
});

describe('barShare', () => {
  it('is the part of the track a value fills', () => {
    expect(barShare(5, 10)).toBe(0.5);
    expect(barShare(12, 10)).toBe(1);
    expect(barShare(3, 0)).toBe(0);
  });
});

describe('stepDay', () => {
  it('moves by a week sideways and by a day up and down, inside the range', () => {
    expect(stepDay('2026-11-15', 'ArrowLeft', '2026-01-01', '2026-11-30')).toBe('2026-11-08');
    expect(stepDay('2026-11-15', 'ArrowDown', '2026-01-01', '2026-11-30')).toBe('2026-11-16');
    expect(stepDay('2026-11-28', 'ArrowRight', '2026-01-01', '2026-11-30')).toBe('2026-11-30');
    expect(stepDay('2026-01-01', 'ArrowUp', '2026-01-01', '2026-11-30')).toBe('2026-01-01');
    expect(stepDay('2026-11-15', 'Enter', '2026-01-01', '2026-11-30')).toBe('2026-11-15');
  });
});
