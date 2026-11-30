import { useEffect, useId, type ReactNode } from 'react';
import { animate, useMotionValue, useTransform } from 'motion/react';
import * as m from 'motion/react-m';
import { cn } from '@/lib/cn';
import { timing, useReducedMotion } from '@/lib/motion';
import { clamp01, polar, ringGeometry, ringTicks } from './math';

export interface ProgressRingProps {
  /** 0..1 */
  value: number;
  /** Text alternative, e.g. "5 of 8 habits done today". */
  label: string;
  size?: number;
  stroke?: number;
  /**
   * `aurora` is the luminous ring (one per screen): gradient stroke, halo and the point of light riding
   * its leading end. `accent` and `xp` are quiet rings for use inside lists.
   */
  tone?: 'aurora' | 'accent' | 'xp';
  /** Number of bezel ticks around the ring; they light up as progress sweeps past them. */
  ticks?: number;
  className?: string;
  children?: ReactNode;
}

export function ProgressRing({
  value,
  label,
  size = 220,
  stroke = 12,
  tone = 'aurora',
  ticks = 0,
  className,
  children,
}: ProgressRingProps) {
  const id = useId();
  const reduced = useReducedMotion();
  const target = clamp01(value);
  const aurora = tone === 'aurora';
  // The bezel and the halo need room outside the ring itself.
  const inset = ticks > 0 ? Math.max(10, stroke) : aurora ? stroke * 0.6 : 0;
  const { center, radius, circumference } = ringGeometry(size, stroke, inset);

  const progress = useMotionValue(reduced ? target : 0);
  useEffect(() => {
    const controls = animate(
      progress,
      target,
      reduced ? { duration: 0 } : { duration: 0.9, ease: timing.ease },
    );
    return () => controls.stop();
  }, [progress, target, reduced]);

  const dashoffset = useTransform(progress, (v) => circumference * (1 - v));
  const headX = useTransform(progress, (v) => polar(center, center, radius, v * 360).x);
  const headY = useTransform(progress, (v) => polar(center, center, radius, v * 360).y);
  const headOpacity = useTransform(progress, [0, 0.02, 1], [0, 1, 1]);

  const bezel =
    ticks > 0 ? ringTicks(ticks, target, center, radius + stroke / 2 + 5, radius + stroke / 2 + 9) : [];

  return (
    <div
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={label}
        className="overflow-visible"
      >
        <defs>
          <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" className="stop-accent" />
            <stop offset="0.5" className="stop-accent-3" />
            <stop offset="1" className="stop-accent-2" />
          </linearGradient>
          <filter id={`${id}-blur`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation={stroke * 0.75} />
          </filter>
          <radialGradient id={`${id}-head`}>
            <stop offset="0" className="stop-accent" stopOpacity="0.9" />
            <stop offset="1" className="stop-accent" stopOpacity="0" />
          </radialGradient>
        </defs>

        {bezel.map((tick, index) => (
          <line
            key={index}
            x1={tick.from.x}
            y1={tick.from.y}
            x2={tick.to.x}
            y2={tick.to.y}
            strokeWidth="1.25"
            strokeLinecap="round"
            className={cn(
              'transition-[stroke,opacity] duration-300',
              tick.lit ? 'stroke-accent opacity-90' : 'stroke-faint opacity-40',
            )}
            style={{ transitionDelay: reduced ? '0ms' : `${index * 9}ms` }}
          />
        ))}

        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className="stroke-glass-hover"
        />

        <g transform={`rotate(-90 ${center} ${center})`}>
          {aurora ? (
            <m.circle
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke={`url(#${id}-g)`}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={circumference}
              style={{ strokeDashoffset: dashoffset, opacity: target > 0 ? 0.55 : 0 }}
              filter={`url(#${id}-blur)`}
            />
          ) : null}
          <m.circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={aurora ? `url(#${id}-g)` : undefined}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            className={cn(tone === 'accent' && 'stroke-accent', tone === 'xp' && 'stroke-xp')}
            style={{ strokeDashoffset: dashoffset, opacity: target > 0 ? 1 : 0 }}
          />
        </g>

        {aurora ? (
          <m.g style={{ opacity: headOpacity }}>
            <m.circle cx={headX} cy={headY} r={stroke * 1.1} fill={`url(#${id}-head)`} />
            <m.circle cx={headX} cy={headY} r={stroke * 0.24} className="fill-ink" />
          </m.g>
        ) : null}
      </svg>
      {children ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
      ) : null}
    </div>
  );
}
