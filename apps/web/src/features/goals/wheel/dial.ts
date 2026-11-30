/** Geometry of the score dial: a 270° arc that starts at the lower left and sweeps clockwise. */
export const DIAL_START = 225;
export const DIAL_SWEEP = 270;

export interface DialPoint {
  x: number;
  y: number;
}

/** A point on a circle; 0° is the top, angles grow clockwise. */
export function dialPoint(center: number, radius: number, angle: number): DialPoint {
  const radians = ((angle - 90) * Math.PI) / 180;
  return { x: center + radius * Math.cos(radians), y: center + radius * Math.sin(radians) };
}

export function angleOfValue(value: number, max: number): number {
  return DIAL_START + (Math.min(max, Math.max(0, value)) / max) * DIAL_SWEEP;
}

/**
 * The value under a pointer at (`dx`, `dy`) from the centre. The gap at the bottom of the dial belongs
 * to whichever end is nearer, so a thumb that overshoots lands on 0 or on the maximum, never jumps.
 */
export function valueAtPoint(dx: number, dy: number, max: number): number {
  const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360;
  const along = (angle - DIAL_START + 360) % 360;
  if (along > DIAL_SWEEP) return along - DIAL_SWEEP < (360 - DIAL_SWEEP) / 2 ? max : 0;
  return Math.round((along / DIAL_SWEEP) * max);
}

/** SVG path of the whole arc, and its length (what `stroke-dasharray` is measured in). */
export function dialArc(center: number, radius: number): { path: string; length: number } {
  const start = dialPoint(center, radius, DIAL_START);
  const end = dialPoint(center, radius, DIAL_START + DIAL_SWEEP);
  return {
    path: `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 1 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
    length: (DIAL_SWEEP / 360) * 2 * Math.PI * radius,
  };
}
