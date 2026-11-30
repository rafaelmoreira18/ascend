import { useId } from 'react';
import * as m from 'motion/react-m';
import { cn } from '@/lib/cn';
import { timing, useReducedMotion } from '@/lib/motion';
import { polar, polygonPath, radarLabel, radarPoints } from './math';

export interface RadarAxis {
  key: string;
  label: string;
  /** A life-area hue name (`teal`, `rose`...): tints the vertex of the main series. */
  color?: string;
}

export interface RadarSeries {
  key: string;
  /** Used in the text alternative ("Today", "Three months ago"). */
  label: string;
  /** One value per axis, in the order of `axes`. */
  values: readonly number[];
  /** The main series is luminous; `ghost` series sit behind it for comparison. */
  variant?: 'main' | 'ghost';
}

export interface RadarProps {
  axes: readonly RadarAxis[];
  series: readonly RadarSeries[];
  max?: number;
  size?: number;
  /** Sentence that opens the text alternative. */
  summary: string;
  /** Makes each axis a button (the Life Wheel uses it to open an area). */
  onSelectAxis?: (key: string) => void;
  /** Hide the axis names when the chart is a thumbnail. */
  labels?: boolean;
  className?: string;
}

/**
 * Radar / wheel chart. The web grows out of the centre; every axis value is also listed in a visually
 * hidden table, so the chart is never the only way to read the numbers.
 */
export function Radar({
  axes,
  series,
  max = 10,
  size = 320,
  summary,
  onSelectAxis,
  labels = true,
  className,
}: RadarProps) {
  const id = useId();
  const reduced = useReducedMotion();
  const count = axes.length;
  const center = size / 2;
  const radius = size / 2 - (labels ? 60 : 6);
  const rings = [0.25, 0.5, 0.75, 1];
  const main = series.find((item) => item.variant !== 'ghost') ?? series[0];
  const collapsed = polygonPath(axes.map(() => ({ x: center, y: center })));

  if (count < 3) return null;

  return (
    <figure className={cn('m-0 inline-flex flex-col items-center', className)}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-labelledby={`${id}-t`}
        className="max-w-full overflow-visible"
      >
        <title id={`${id}-t`}>{summary}</title>
        <defs>
          <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" className="stop-accent" />
            <stop offset="0.5" className="stop-accent-3" />
            <stop offset="1" className="stop-accent-2" />
          </linearGradient>
          <radialGradient id={`${id}-f`}>
            <stop offset="0" className="stop-accent-3" stopOpacity="0.1" />
            <stop offset="1" className="stop-accent" stopOpacity="0.34" />
          </radialGradient>
        </defs>

        {rings.map((ring) => (
          <path
            key={ring}
            d={polygonPath(
              axes.map((_, index) => polar(center, center, radius * ring, (index / count) * 360)),
            )}
            fill="none"
            className={ring === 1 ? 'stroke-line' : 'stroke-hairline'}
            strokeDasharray={ring === 1 ? undefined : '2 5'}
            strokeLinecap="round"
          />
        ))}
        {axes.map((axis, index) => {
          const end = polar(center, center, radius, (index / count) * 360);
          return (
            <line key={axis.key} x1={center} y1={center} x2={end.x} y2={end.y} className="stroke-hairline" />
          );
        })}

        {series.map((item) => {
          const ghost = item.variant === 'ghost';
          const path = polygonPath(radarPoints(item.values, max, radius, center, center));
          return (
            <m.path
              key={item.key}
              d={path}
              initial={reduced ? false : { d: collapsed, opacity: 0 }}
              animate={{ d: path, opacity: 1 }}
              transition={{ duration: 0.8, ease: timing.ease, delay: ghost ? 0 : 0.12 }}
              fill={ghost ? 'none' : `url(#${id}-f)`}
              stroke={ghost ? undefined : `url(#${id}-g)`}
              strokeWidth={ghost ? 1.25 : 2}
              strokeLinejoin="round"
              strokeDasharray={ghost ? '3 4' : undefined}
              className={ghost ? 'stroke-faint' : undefined}
            />
          );
        })}

        {main
          ? radarPoints(main.values, max, radius, center, center).map((point, index) => {
              const axis = axes[index];
              if (!axis) return null;
              return (
                <m.circle
                  key={axis.key}
                  cx={point.x}
                  cy={point.y}
                  r="3.25"
                  className="stroke-bg"
                  strokeWidth="1.5"
                  style={{ fill: axis.color ? `var(--area-${axis.color})` : 'var(--accent)' }}
                  initial={reduced ? false : { opacity: 0, scale: 0 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.5 + index * 0.03, duration: 0.25 }}
                />
              );
            })
          : null}

        {labels
          ? axes.map((axis, index) => {
              const at = radarLabel(index, count, radius + 12, center, center);
              const text = (
                <text
                  x={at.x}
                  y={at.y}
                  textAnchor={at.anchor}
                  dominantBaseline={at.baseline}
                  className={cn(
                    'fill-dim text-[11px] font-medium',
                    onSelectAxis && 'cursor-pointer hover:fill-ink',
                  )}
                >
                  {axis.label}
                </text>
              );
              return onSelectAxis ? (
                <g
                  key={axis.key}
                  role="button"
                  tabIndex={0}
                  aria-label={`${axis.label}: ${main?.values[index] ?? 0}/${max}`}
                  onClick={() => onSelectAxis(axis.key)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelectAxis(axis.key);
                    }
                  }}
                >
                  {/* A generous invisible target: the label alone is too small for a thumb. */}
                  <circle cx={at.x} cy={at.y} r="22" fill="transparent" />
                  {text}
                </g>
              ) : (
                <g key={axis.key} aria-hidden="true">
                  {text}
                </g>
              );
            })
          : null}
      </svg>

      <figcaption className="sr-only">
        <p>{summary}</p>
        <table>
          <thead>
            <tr>
              <th />
              {series.map((item) => (
                <th key={item.key} scope="col">
                  {item.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {axes.map((axis, index) => (
              <tr key={axis.key}>
                <th scope="row">{axis.label}</th>
                {series.map((item) => (
                  <td key={item.key}>{`${item.values[index] ?? 0}/${max}`}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
