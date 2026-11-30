import * as m from 'motion/react-m';
import { cn } from '@/lib/cn';
import { timing, useReducedMotion } from '@/lib/motion';
import { Icon, type IconName } from '../icons/Icon';
import { barShare } from './series';

export interface BarListItem {
  key: string;
  label: string;
  icon?: IconName | (string & {});
  /** A life-area hue name (`teal`, `rose`...) for the main bar; the accent when absent. */
  color?: string;
  /** The main measure and how it is written at the end of the row. */
  value: number;
  valueLabel: string;
  /** A second measure of the same thing on its own scale, drawn as a thinner, hollow bar under the first. */
  secondary?: { value: number; valueLabel: string };
  /** A line under the label, for what the numbers are made of. */
  detail?: string;
}

export interface BarListProps {
  items: readonly BarListItem[];
  /** Top of the scale of the main bars; the largest value when absent. */
  max?: number;
  /** Top of the scale of the secondary bars. */
  secondaryMax?: number;
  /** Names of the two measures, shown as a key above the list. */
  legend?: { primary: string; secondary?: string };
  /** Text alternative: what the list compares and the headline finding. */
  summary: string;
  onSelect?: (key: string) => void;
  className?: string;
}

/**
 * Labelled horizontal bars, one row per item, grown from the left one after the other. With a secondary
 * measure each row carries two bars on two scales, so a gap between them (a lot of one, little of the
 * other) is read at a glance. The two bars differ in shape as well as tone, and every value is written.
 */
export function BarList({ items, max, secondaryMax, legend, summary, onSelect, className }: BarListProps) {
  const reduced = useReducedMotion();
  const top = max ?? Math.max(0, ...items.map((item) => item.value));
  const secondaryTop = secondaryMax ?? Math.max(0, ...items.map((item) => item.secondary?.value ?? 0));

  return (
    <figure className={cn('m-0', className)}>
      <figcaption className="sr-only">{summary}</figcaption>
      {legend ? (
        <p className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-dim" aria-hidden="true">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-5 rounded-full bg-accent" />
            {legend.primary}
          </span>
          {legend.secondary ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-5 rounded-full border border-dim" />
              {legend.secondary}
            </span>
          ) : null}
        </p>
      ) : null}
      <ul className="flex flex-col gap-3.5">
        {items.map((item, index) => {
          const tint = item.color ? `var(--area-${item.color})` : 'var(--accent)';
          const grow = (share: number, delay: number) => ({
            initial: reduced ? false : ({ scaleX: 0 } as const),
            animate: { scaleX: share },
            transition: { duration: 0.6, ease: timing.ease, delay: reduced ? 0 : delay },
          });
          const row = (
            <>
              <span className="flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2 text-sm text-ink">
                  {item.icon ? (
                    <span className="flex shrink-0" style={{ color: tint }}>
                      <Icon name={item.icon} size={16} />
                    </span>
                  ) : null}
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="num shrink-0 text-xs text-dim">
                  {item.valueLabel}
                  {item.secondary ? <span className="ml-2 text-ink">{item.secondary.valueLabel}</span> : null}
                </span>
              </span>
              <span
                className="mt-1.5 block h-2 overflow-hidden rounded-full bg-glass-hover"
                aria-hidden="true"
              >
                <m.span
                  className="block h-full origin-left rounded-full"
                  style={{ backgroundColor: tint }}
                  {...grow(barShare(item.value, top), index * 0.04)}
                />
              </span>
              {item.secondary ? (
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full" aria-hidden="true">
                  <m.span
                    className="block h-full origin-left rounded-full border border-dim"
                    {...grow(barShare(item.secondary.value, secondaryTop), index * 0.04 + 0.1)}
                  />
                </span>
              ) : null}
              {item.detail ? <span className="mt-1 block text-xs text-faint">{item.detail}</span> : null}
            </>
          );
          return (
            <li key={item.key}>
              {onSelect ? (
                <button
                  type="button"
                  onClick={() => onSelect(item.key)}
                  className="block w-full rounded-control text-left"
                >
                  {row}
                </button>
              ) : (
                row
              )}
            </li>
          );
        })}
      </ul>
    </figure>
  );
}
