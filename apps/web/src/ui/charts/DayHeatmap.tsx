import { useEffect, useMemo, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { cn } from '@/lib/cn';
import { heatLevel, heatmapCells, heatmapMonths } from './math';
import { stepDay } from './series';

export interface DayHeatmapProps {
  /** First and last day shown, both included (ISO dates). */
  from: string;
  to: string;
  /** Intensity per day, 0..1. Days missing from the map are empty. */
  values: ReadonlyMap<string, number>;
  /** Days that carry a mark on top of their intensity (a perfect day). */
  marked?: ReadonlySet<string>;
  /** The day whose detail is open, outlined in the grid. */
  selected: string | null;
  onSelect: (day: string) => void;
  /** Text alternative: the totals the grid shows. */
  summary: string;
  /** Short month name for a `YYYY-MM` key. */
  formatMonth: (month: string) => string;
  /** One-letter weekday names, Sunday first; Monday, Wednesday and Friday are written beside the grid. */
  weekdays: readonly string[];
  /** Labels of the legend. */
  legend: { less: string; more: string; marked?: string };
  cell?: number;
  gap?: number;
  className?: string;
}

const levels = [
  'fill-glass-hover',
  'fill-accent/25',
  'fill-accent/50',
  'fill-accent/75',
  'fill-accent',
] as const;

/**
 * The calendar heatmap with days that can be picked: tap a square (or move with the arrow keys) and the
 * caller shows that day. One column per ISO week; on a phone the grid scrolls sideways and opens on the
 * most recent weeks. Marked days carry a dot, so the mark does not depend on the shade.
 */
export function DayHeatmap({
  from,
  to,
  values,
  marked,
  selected,
  onSelect,
  summary,
  formatMonth,
  weekdays,
  legend,
  cell = 14,
  gap = 3,
  className,
}: DayHeatmapProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const cells = useMemo(() => heatmapCells(from, to), [from, to]);
  const months = useMemo(() => heatmapMonths(cells), [cells]);
  const byPosition = useMemo(
    () => new Map(cells.map((item) => [`${item.column}:${item.row}`, item.day])),
    [cells],
  );

  const columns = (cells[cells.length - 1]?.column ?? 0) + 1;
  const pitch = cell + gap;
  const top = 18;
  // One pixel of room on every side, so the outline of a picked day at the edge is not clipped.
  const edge = 1.5;
  const width = columns * pitch - gap + edge * 2;
  const height = top + 7 * pitch - gap + edge;

  useEffect(() => {
    const node = scroller.current;
    if (node) node.scrollLeft = node.scrollWidth;
  }, [columns]);

  // One handler for the whole grid: the nearest square wins, so a thumb does not have to hit 14 px.
  const onClick = (event: MouseEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const column = Math.floor((event.clientX - bounds.left - edge + gap / 2) / pitch);
    const row = Math.floor((event.clientY - bounds.top - top + gap / 2) / pitch);
    const day = byPosition.get(`${column}:${Math.min(6, Math.max(0, row))}`);
    if (day) onSelect(day);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!event.key.startsWith('Arrow') || cells.length === 0) return;
    event.preventDefault();
    onSelect(selected ? stepDay(selected, event.key, from, to) : to);
  };

  return (
    <figure className={cn('m-0', className)}>
      <div className="flex gap-2">
        <div
          className="grid shrink-0 text-[10px] leading-none text-faint"
          style={{ paddingTop: top, gridTemplateRows: `repeat(7, ${cell}px)`, rowGap: gap }}
          aria-hidden="true"
        >
          {[1, 2, 3, 4, 5, 6, 0].map((weekday, row) => (
            <span key={weekday} className="flex items-center">
              {row % 2 === 0 ? weekdays[weekday] : null}
            </span>
          ))}
        </div>
        <div
          ref={scroller}
          className="no-scrollbar min-w-0 flex-1 overflow-x-auto rounded-[6px]"
          tabIndex={0}
          role="group"
          aria-label={summary}
          onKeyDown={onKeyDown}
        >
          <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            aria-hidden="true"
            className="block cursor-pointer"
            onClick={onClick}
          >
            {months.map(({ month, column }, index) => {
              const next = months[index + 1]?.column ?? columns;
              if (next - column < 3 || column >= columns) return null;
              return (
                <text
                  key={month}
                  x={edge + column * pitch}
                  y={10}
                  className="fill-faint text-[10px] font-medium"
                >
                  {formatMonth(month)}
                </text>
              );
            })}
            {cells.map((item) => {
              const x = edge + item.column * pitch;
              const y = top + item.row * pitch;
              return (
                <g key={item.day} className="animate-fade" style={{ animationDelay: `${item.column * 9}ms` }}>
                  <rect
                    x={x}
                    y={y}
                    width={cell}
                    height={cell}
                    rx={3.5}
                    className={levels[heatLevel(values.get(item.day))]}
                  />
                  {marked?.has(item.day) ? (
                    <circle cx={x + cell / 2} cy={y + cell / 2} r={cell / 7} className="fill-bg" />
                  ) : null}
                  {item.day === selected ? (
                    <rect
                      x={x - 1}
                      y={y - 1}
                      width={cell + 2}
                      height={cell + 2}
                      rx={4.5}
                      fill="none"
                      strokeWidth="1.5"
                      className="stroke-ink"
                    />
                  ) : null}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
      <figcaption
        className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-faint"
        aria-hidden="true"
      >
        <span className="inline-flex items-center gap-1.5">
          {legend.marked ? (
            <>
              <svg width={12} height={12} className="block">
                <rect width={12} height={12} rx={3} className="fill-accent" />
                <circle cx={6} cy={6} r={1.75} className="fill-bg" />
              </svg>
              {legend.marked}
            </>
          ) : null}
        </span>
        <span className="inline-flex items-center gap-1.5">
          {legend.less}
          <svg width={5 * 15 - 3} height={12} className="block">
            {levels.map((level, index) => (
              <rect key={level} x={index * 15} width={12} height={12} rx={3} className={level} />
            ))}
          </svg>
          {legend.more}
        </span>
      </figcaption>
    </figure>
  );
}
