import { describe, expect, it } from 'vitest';
import { DIAL_START, DIAL_SWEEP, angleOfValue, dialArc, dialPoint, valueAtPoint } from './dial';

/** Offset from the centre of a point at `angle` (0 = top, clockwise). */
const at = (angle: number) => {
  const point = dialPoint(0, 100, angle);
  return [point.x, point.y] as const;
};

describe('dial geometry', () => {
  it('spreads the values along the arc', () => {
    expect(angleOfValue(0, 10)).toBe(DIAL_START);
    expect(angleOfValue(5, 10)).toBe(DIAL_START + DIAL_SWEEP / 2);
    expect(angleOfValue(10, 10)).toBe(DIAL_START + DIAL_SWEEP);
    expect(angleOfValue(42, 10)).toBe(DIAL_START + DIAL_SWEEP);
  });

  it('reads the value under the pointer, the inverse of where the knob is drawn', () => {
    for (let value = 0; value <= 10; value += 1) {
      expect(valueAtPoint(...at(angleOfValue(value, 10)), 10)).toBe(value);
    }
    // Straight up is the middle of the arc.
    expect(valueAtPoint(0, -100, 10)).toBe(5);
  });

  it('gives the gap at the bottom to the nearer end', () => {
    expect(valueAtPoint(...at(170), 10)).toBe(10);
    expect(valueAtPoint(...at(190), 10)).toBe(0);
  });

  it('measures the arc it draws', () => {
    const arc = dialArc(132, 108);
    expect(arc.length).toBeCloseTo(0.75 * 2 * Math.PI * 108);
    expect(arc.path).toMatch(/^M [\d.]+ [\d.]+ A 108 108 0 1 1 [\d.]+ [\d.]+$/);
  });
});
