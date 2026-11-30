import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import * as m from 'motion/react-m';
import { cn } from '@/lib/cn';
import { timing, useReducedMotion } from '@/lib/motion';
import { smoothPath } from './math';
import { areaGeometry, nearestIndex, tickIndexes } from './series';
import { useElementWidth } from './useElementWidth';

export interface AreaChartPoint {
  key: string;
  value: number;
  /** Name of the point on the axis and in the readout ("Nov 3"). */
  label: string;
}

export interface AreaChartProps {
  points: readonly AreaChartPoint[];
  /** Text alternative: what the series shows and its headline numbers. */
  summary: string;
  /** How a value is written in the readout and on the scale ("65 XP"). */
  formatValue: (value: number) => string;
  /** Column headers of the table offered to screen readers. */
  columns: { label: string; value: string };
  height?: number;
  tone?: 'xp' | 'accent';
  className?: string;
}

const strokes = { xp: 'stroke-xp', accent: 'stroke-accent' } as const;
const fills = { xp: 'fill-xp', accent: 'fill-accent' } as const;
const texts = { xp: 'text-xp', accent: 'text-accent' } as const;
const stops = { xp: 'var(--xp)', accent: 'var(--accent)' } as const;

/**
 * A series over time as a filled line that starts at zero. The line draws itself in and the fill fades
 * up behind it. Dragging, tapping or the arrow keys pick a point, whose value is read out above the plot;
 * with nothing picked the readout shows the latest point.
 */
export function AreaChart({
  points,
  summary,
  formatValue,
  columns,
  height = 168,
  tone = 'xp',
  className,
}: AreaChartProps) {
  const id = useId();
  const reduced = useReducedMotion();
  const [frame, width] = useElementWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<number | null>(null);

  const box = { width, height, top: 16, right: 6, bottom: 22, left: 6 };
  const geometry = areaGeometry(
    points.map((point) => point.value),
    box,
  );
  const line = smoothPath(geometry.points);
  const first = geometry.points[0];
  const last = geometry.points[geometry.points.length - 1];
  const active = picked !== null && picked < points.length ? picked : points.length - 1;
  const activePoint = geometry.points[active];
  const activeDatum = points[active];
  const ticks = tickIndexes(points.length, width < 360 ? 3 : 5);

  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const index = nearestIndex(geometry.points, event.clientX - bounds.left);
    if (index >= 0) setPicked(index);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!delta || points.length === 0) return;
    event.preventDefault();
    setPicked(Math.min(points.length - 1, Math.max(0, active + delta)));
  };

  return (
    <figure className={cn('m-0', className)}>
      <p className="mb-1 flex items-baseline justify-between gap-3 text-xs" aria-hidden="true">
        <span className="text-faint">{activeDatum?.label}</span>
        <span className={cn('num text-sm font-medium', texts[tone])}>
          {activeDatum ? formatValue(activeDatum.value) : null}
        </span>
      </p>
      <div
        ref={frame}
        role="group"
        tabIndex={0}
        aria-label={summary}
        onKeyDown={onKeyDown}
        onBlur={() => setPicked(null)}
        className="rounded-control outline-offset-4"
      >
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          aria-hidden="true"
          className="block touch-pan-y select-none overflow-visible"
          onPointerDown={pick}
          onPointerMove={(event) => {
            if (event.pointerType === 'mouse' || event.buttons > 0) pick(event);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === 'mouse') setPicked(null);
          }}
        >
          <defs>
            <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: stops[tone] }} stopOpacity="0.32" />
              <stop offset="1" style={{ stopColor: stops[tone] }} stopOpacity="0" />
            </linearGradient>
          </defs>

          {geometry.guides.map((guide, index) => (
            <g key={guide.value}>
              <line
                x1={box.left}
                x2={width - box.right}
                y1={guide.y}
                y2={guide.y}
                className={index === 0 ? 'stroke-line' : 'stroke-hairline'}
                strokeDasharray={index === 0 ? undefined : '2 5'}
              />
              {index === geometry.guides.length - 1 ? (
                <text x={box.left} y={guide.y - 4} className="fill-faint text-[10px]">
                  {formatValue(guide.value)}
                </text>
              ) : null}
            </g>
          ))}

          {ticks.map((index) => {
            const point = geometry.points[index];
            const datum = points[index];
            if (!point || !datum) return null;
            const anchor = index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle';
            return (
              <text
                key={datum.key}
                x={point.x}
                y={height - 6}
                textAnchor={points.length === 1 ? 'middle' : anchor}
                className="fill-faint text-[10px]"
              >
                {datum.label}
              </text>
            );
          })}

          {first && last && geometry.points.length > 1 ? (
            <>
              <m.path
                d={`${line} L${last.x} ${geometry.baseline} L${first.x} ${geometry.baseline} Z`}
                fill={`url(#${id}-fill)`}
                initial={reduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.3 }}
              />
              <m.path
                d={line}
                fill="none"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={strokes[tone]}
                initial={reduced ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.9, ease: timing.ease }}
              />
            </>
          ) : null}

          {activePoint ? (
            <g>
              {picked !== null ? (
                <line
                  x1={activePoint.x}
                  x2={activePoint.x}
                  y1={box.top}
                  y2={geometry.baseline}
                  className="stroke-line"
                />
              ) : null}
              <m.circle
                cx={activePoint.x}
                cy={activePoint.y}
                r="4"
                strokeWidth="2"
                className={cn('stroke-bg', fills[tone])}
                initial={reduced ? false : { scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: picked === null ? 0.75 : 0, duration: 0.2 }}
              />
            </g>
          ) : null}
        </svg>
      </div>
      <figcaption className="sr-only">
        <p>{summary}</p>
        <table>
          <thead>
            <tr>
              <th scope="col">{columns.label}</th>
              <th scope="col">{columns.value}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.key}>
                <th scope="row">{point.label}</th>
                <td>{formatValue(point.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
