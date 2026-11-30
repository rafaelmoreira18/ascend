import { useId } from 'react';
import * as m from 'motion/react-m';
import { cn } from '@/lib/cn';
import { timing, useReducedMotion } from '@/lib/motion';
import { smoothPath, sparklinePoints } from './math';

export interface SparklineProps {
  values: readonly number[];
  /** Text alternative, e.g. "XP per day over the last 14 days, rising from 20 to 65". */
  label: string;
  width?: number;
  height?: number;
  tone?: 'accent' | 'xp' | 'dim';
  /** Soft fill under the line. */
  area?: boolean;
  className?: string;
}

const strokes = { accent: 'stroke-accent', xp: 'stroke-xp', dim: 'stroke-dim' } as const;
const fills = { accent: 'fill-accent', xp: 'fill-xp', dim: 'fill-dim' } as const;
const stops = { accent: 'var(--accent)', xp: 'var(--xp)', dim: 'var(--text-dim)' } as const;

/** A trend in a few pixels: the line draws itself in and ends on a dot at the latest value. */
export function Sparkline({
  values,
  label,
  width = 120,
  height = 36,
  tone = 'accent',
  area = true,
  className,
}: SparklineProps) {
  const id = useId();
  const reduced = useReducedMotion();
  const points = sparklinePoints(values, width, height, 4);
  const line = smoothPath(points);
  const last = points[points.length - 1];
  const first = points[0];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      className={cn('shrink-0 overflow-visible', className)}
    >
      {points.length > 1 && first && last ? (
        <>
          {area ? (
            <>
              <defs>
                <linearGradient id={`${id}-a`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" style={{ stopColor: stops[tone] }} stopOpacity="0.28" />
                  <stop offset="1" style={{ stopColor: stops[tone] }} stopOpacity="0" />
                </linearGradient>
              </defs>
              <m.path
                d={`${line} L${last.x} ${height} L${first.x} ${height} Z`}
                fill={`url(#${id}-a)`}
                initial={reduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.5, delay: 0.25 }}
              />
            </>
          ) : null}
          <m.path
            d={line}
            fill="none"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={strokes[tone]}
            initial={reduced ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.7, ease: timing.ease }}
          />
        </>
      ) : null}
      {last ? (
        <m.circle
          cx={last.x}
          cy={last.y}
          r="2.75"
          className={fills[tone]}
          initial={reduced ? false : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: points.length > 1 ? 0.55 : 0, duration: 0.25 }}
        />
      ) : null}
    </svg>
  );
}
