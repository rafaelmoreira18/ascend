import type { InsightsWeekday } from '@ascend/contracts';
import * as m from 'motion/react-m';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { weekdayLabels } from '@/lib/format';
import { timing, useReducedMotion } from '@/lib/motion';
import { longWeekdays } from '../format';
import { WEEK_ORDER, percent } from '../model';

export interface WeekdayColumnsProps {
  weekdays: readonly InsightsWeekday[];
  /** The weekday to single out (0 = Sunday), if any. */
  best?: number | null;
  height?: number;
  className?: string;
}

/**
 * Completion by weekday as seven columns, Monday first. Each column carries its percentage, the best one
 * is filled with the accent, and a weekday with nothing expected is a short dashed stub rather than a
 * zero.
 */
export function WeekdayColumns({ weekdays, best = null, height = 88, className }: WeekdayColumnsProps) {
  const { t, i18n } = useTranslation();
  const reduced = useReducedMotion();
  const short = weekdayLabels(i18n.language, 'short');
  const long = longWeekdays(i18n.language);
  const ordered = WEEK_ORDER.map((weekday) => weekdays.find((entry) => entry.weekday === weekday)).filter(
    (entry): entry is InsightsWeekday => entry !== undefined,
  );
  const list = ordered
    .map((entry) =>
      entry.rate === null
        ? t('insights:weekdays.itemOff', { day: long[entry.weekday] })
        : t('insights:weekdays.item', { day: long[entry.weekday], percent: percent(entry.rate) }),
    )
    .join(', ');

  return (
    <div
      role="img"
      aria-label={t('insights:weekdays.summary', { list })}
      className={cn('flex gap-1.5', className)}
    >
      {ordered.map((entry, index) => {
        const off = entry.rate === null;
        const top = entry.weekday === best;
        return (
          <div
            key={entry.weekday}
            className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
            aria-hidden="true"
          >
            <span className={cn('num text-[11px] leading-none', top ? 'text-accent' : 'text-dim')}>
              {off ? '–' : percent(entry.rate)}
            </span>
            <span className="flex w-full items-end justify-center" style={{ height }}>
              {off ? (
                <span className="h-1.5 w-full max-w-7 rounded-full border border-dashed border-faint" />
              ) : (
                <m.span
                  className={cn(
                    'w-full max-w-7 origin-bottom rounded-[6px]',
                    top ? 'bg-accent' : 'bg-glass-hover ring-1 ring-inset ring-line',
                  )}
                  style={{ height: Math.max(4, Math.round((entry.rate ?? 0) * height)) }}
                  initial={reduced ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: 0.5, ease: timing.ease, delay: reduced ? 0 : index * 0.04 }}
                />
              )}
            </span>
            <span className={cn('text-[11px] leading-none', top ? 'text-ink' : 'text-faint')}>
              {short[entry.weekday]}
            </span>
          </div>
        );
      })}
    </div>
  );
}
