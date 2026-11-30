import { useEffect, useMemo, useRef } from 'react';
import { cn } from '@/lib/cn';
import { heatLevel, heatmapCells, heatmapMonths } from './math';

export interface HeatmapProps {
  /** First and last day shown, both included (ISO dates). */
  from: string;
  to: string;
  /** Intensity per day, 0..1. Days missing from the map are empty. */
  values: ReadonlyMap<string, number> | Record<string, number>;
  /** Text alternative: the totals the grid shows ("212 active days, 41 perfect, in the last 12 months"). */
  summary: string;
  /** Short month name for a `YYYY-MM` key; the caller formats it in the user's language. */
  formatMonth: (month: string) => string;
  /** Accessible name of one day, used for its tooltip. */
  formatDay?: (day: string, value: number) => string;
  /** Labels of the two ends of the legend. */
  legend?: { less: string; more: string };
  /** The chart only illustrates (an empty state): it takes no focus and announces nothing. */
  decorative?: boolean;
  cell?: number;
  gap?: number;
  className?: string;
}

/** Fill per level: transparent glass, then four steps of the accent. Shape is constant, so the scale never relies on hue alone. */
const levels = [
  'fill-glass-hover',
  'fill-accent/25',
  'fill-accent/50',
  'fill-accent/75',
  'fill-accent',
] as const;

/**
 * Calendar heatmap, one column per ISO week. It scrolls sideways on a phone and opens on the most recent
 * weeks; columns fade in from left to right.
 */
export function Heatmap({
  from,
  to,
  values,
  summary,
  formatMonth,
  formatDay,
  legend,
  decorative = false,
  cell = 12,
  gap = 3,
  className,
}: HeatmapProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const cells = useMemo(() => heatmapCells(from, to), [from, to]);
  const months = useMemo(() => heatmapMonths(cells), [cells]);
  const read = (day: string) =>
    values instanceof Map ? values.get(day) : (values as Record<string, number>)[day];

  const columns = (cells[cells.length - 1]?.column ?? 0) + 1;
  const pitch = cell + gap;
  const top = 18;
  const width = columns * pitch - gap;
  const height = top + 7 * pitch - gap;

  useEffect(() => {
    const node = scroller.current;
    if (node) node.scrollLeft = node.scrollWidth;
  }, [columns]);

  return (
    <figure className={cn('m-0', className)}>
      <div
        ref={scroller}
        className="no-scrollbar overflow-x-auto"
        // A scrolling region must be reachable by keyboard, unless the chart is only an illustration.
        tabIndex={decorative ? undefined : 0}
        role={decorative ? undefined : 'group'}
        aria-label={decorative ? undefined : summary}
      >
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={summary}
          className="block"
        >
          {months.map(({ month, column }, index) => {
            const next = months[index + 1]?.column ?? columns;
            // A month squeezed into one or two columns has no room for its name.
            if (next - column < 3 || column >= columns) return null;
            return (
              <text key={month} x={column * pitch} y={10} className="fill-faint text-[10px] font-medium">
                {formatMonth(month)}
              </text>
            );
          })}
          {cells.map((item) => {
            const value = read(item.day) ?? 0;
            return (
              <rect
                key={item.day}
                x={item.column * pitch}
                y={top + item.row * pitch}
                width={cell}
                height={cell}
                rx={3}
                className={cn('animate-fade', levels[heatLevel(value)])}
                style={{ animationDelay: `${item.column * 9}ms` }}
              >
                {formatDay ? <title>{formatDay(item.day, value)}</title> : null}
              </rect>
            );
          })}
        </svg>
      </div>
      {legend ? (
        <figcaption
          className="mt-3 flex items-center justify-end gap-1.5 text-xs text-faint"
          aria-hidden="true"
        >
          <span>{legend.less}</span>
          <svg width={5 * 15 - 3} height={12} className="block">
            {levels.map((level, index) => (
              <rect key={level} x={index * 15} width={12} height={12} rx={3} className={level} />
            ))}
          </svg>
          <span>{legend.more}</span>
        </figcaption>
      ) : null}
    </figure>
  );
}
