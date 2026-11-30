import { useId } from 'react';
import * as m from 'motion/react-m';
import { cn } from '@/lib/cn';
import { useReducedMotion } from '@/lib/motion';

/** The climb: four steps on a 64 px grid, ending below the point of light. */
const ASCENT_PATH = 'M9 53H21V42H32V31H43V20H50';
const ASCENT_LIGHT = { x: 54, y: 11 };

export interface AscentMarkProps {
  size?: number;
  className?: string;
  /** 0..1: how much of the path is lit. The logo is fully lit; the level visual passes the level fraction. */
  progress?: number;
  /** Draw the path in when it mounts (splash, level-up). */
  animate?: boolean;
  title?: string;
}

/**
 * The brand element: a thin luminous line climbing in steps toward a point of light. It doubles as the
 * level-progress visual, where the lit part of the line is the progress inside the level.
 */
export function AscentMark({ size = 40, className, progress = 1, animate = false, title }: AscentMarkProps) {
  const id = useId();
  const reduced = useReducedMotion();
  const lit = Math.min(1, Math.max(0, progress));
  const draw = animate && !reduced;
  // A thin line when the mark is large; sturdier when it is the size of an icon, so it stays legible.
  const weight = size >= 64 ? 3 : size >= 36 ? 3.6 : 4.4;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={cn('shrink-0 overflow-visible', className)}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <linearGradient id={`${id}-line`} x1="9" y1="53" x2="54" y2="11" gradientUnits="userSpaceOnUse">
          <stop offset="0" className="stop-accent" />
          <stop offset="0.5" className="stop-accent-3" />
          <stop offset="1" className="stop-accent-2" />
        </linearGradient>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0" className="stop-accent" stopOpacity="0.7" />
          <stop offset="0.45" className="stop-accent-3" stopOpacity="0.22" />
          <stop offset="1" className="stop-accent-2" stopOpacity="0" />
        </radialGradient>
      </defs>

      {lit < 1 && (
        <path
          d={ASCENT_PATH}
          className="stroke-line"
          strokeWidth={weight}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      <m.path
        d={ASCENT_PATH}
        stroke={`url(#${id}-line)`}
        strokeWidth={weight}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={draw ? { pathLength: 0 } : false}
        animate={{ pathLength: lit }}
        transition={{ duration: draw ? 1.1 : 0.32, ease: [0.22, 1, 0.36, 1] }}
      />
      <m.g
        initial={draw ? { opacity: 0, scale: 0.4 } : false}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: draw ? 0.85 : 0, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformOrigin: `${ASCENT_LIGHT.x}px ${ASCENT_LIGHT.y}px` }}
      >
        <circle cx={ASCENT_LIGHT.x} cy={ASCENT_LIGHT.y} r="12" fill={`url(#${id}-halo)`} />
        <circle cx={ASCENT_LIGHT.x} cy={ASCENT_LIGHT.y} r="3.4" className="fill-ink" />
      </m.g>
    </svg>
  );
}
