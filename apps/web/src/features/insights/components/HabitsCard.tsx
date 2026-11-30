import type { InsightsOverview } from '@ascend/contracts';
import * as m from 'motion/react-m';
import { useTranslation } from 'react-i18next';
import { timing, useReducedMotion } from '@/lib/motion';
import { Chip, Icon } from '@/ui';
import { longWeekdays } from '../format';
import { percent } from '../model';
import { Quiet, Section } from './Section';
import { WeekdayColumns } from './WeekdayColumns';

export interface HabitsCardProps {
  overview: InsightsOverview;
  onOpen: (habitId: string) => void;
  className?: string;
}

/**
 * Every habit with its completion in the period, best first, the best and the weakest named as such.
 * A row opens the habit's own sheet. Under the list, the same completion split by weekday.
 */
export function HabitsCard({ overview, onOpen, className }: HabitsCardProps) {
  const { t, i18n } = useTranslation();
  const reduced = useReducedMotion();
  const { habits, bestHabitId, weakestHabitId, weekdays, bestWeekday } = overview;
  const days = longWeekdays(i18n.language);

  return (
    <Section title={t('insights:habits.title')} className={className}>
      {habits.length === 0 ? (
        <Quiet>{t('insights:habits.empty')}</Quiet>
      ) : (
        <>
          <p className="sr-only">{t('insights:habits.summary', { days: overview.days })}</p>
          <ul className="-mx-2 flex flex-col">
            {habits.map((habit, index) => (
              <li key={habit.id}>
                <button
                  type="button"
                  onClick={() => onOpen(habit.id)}
                  aria-haspopup="dialog"
                  className="flex min-h-14 w-full items-center gap-3 rounded-control px-2 py-2 text-left transition-colors duration-180 hover:bg-glass"
                >
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-control bg-glass-hover text-dim"
                    aria-hidden="true"
                  >
                    <Icon name={habit.icon} size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-ink">{habit.name}</span>
                    <span
                      className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-glass-hover"
                      aria-hidden="true"
                    >
                      <m.span
                        className="block h-full origin-left rounded-full bg-accent"
                        initial={reduced ? false : { scaleX: 0 }}
                        animate={{ scaleX: habit.rate ?? 0 }}
                        transition={{ duration: 0.55, ease: timing.ease, delay: reduced ? 0 : index * 0.035 }}
                      />
                    </span>
                    <span className="mt-1 flex min-h-6 items-center justify-between gap-2 text-xs text-faint">
                      {habit.rate === null
                        ? t('insights:habits.unrated')
                        : t(`insights:habits.${habit.unit}`, {
                            done: habit.done,
                            scheduled: habit.scheduled,
                          })}
                      {habit.id === bestHabitId ? (
                        <Chip tone="success">{t('insights:habits.best')}</Chip>
                      ) : null}
                      {habit.id === weakestHabitId ? (
                        <Chip tone="xp">{t('insights:habits.weakest')}</Chip>
                      ) : null}
                    </span>
                  </span>
                  <span className="num w-11 shrink-0 text-right text-sm font-medium text-ink">
                    {habit.rate === null ? '–' : `${percent(habit.rate)}%`}
                  </span>
                  <Icon name="chevron-right" size={16} className="text-faint" />
                </button>
              </li>
            ))}
          </ul>

          {overview.completion.scheduled > 0 ? (
            <div className="mt-4 border-t border-hairline pt-4">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <p className="eyebrow">{t('insights:weekdays.title')}</p>
                {bestWeekday !== null ? (
                  <p className="text-xs text-dim">
                    {t('insights:weekdays.best', { day: days[bestWeekday] })}
                  </p>
                ) : null}
              </div>
              <WeekdayColumns weekdays={weekdays} best={bestWeekday} />
            </div>
          ) : null}
        </>
      )}
    </Section>
  );
}
