import type { InsightsHabit, InsightsHabitRate } from '@ascend/contracts';
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/lib/errors';
import { formatNumber } from '@/lib/format';
import { AreaChart, Button, Icon, Sheet, Skeleton } from '@/ui';
import { useHabitInsights, type Period } from '../api';
import { decimal, shortDay } from '../format';
import { percent, valueSeries } from '../model';
import { HabitCalendar } from './HabitCalendar';
import { WeekdayColumns } from './WeekdayColumns';

export interface HabitInsightSheetProps {
  /** The habit as the list knows it: enough to title the sheet while its detail loads. */
  habit: InsightsHabitRate | null;
  open: boolean;
  days: Period;
  onClose: () => void;
}

function Figure({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div className="glass min-w-0 flex-1 rounded-control px-3 py-2.5">
      <p className="num whitespace-nowrap text-base font-medium leading-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs leading-tight text-dim">{label}</p>
      {note ? <p className="num mt-0.5 text-[11px] leading-tight text-faint">{note}</p> : null}
    </div>
  );
}

function Detail({ detail }: { detail: InsightsHabit }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { habit, streak, completion, values } = detail;
  const unit = habit.kind === 'timed' ? t('common:units.minutes') : (habit.unit ?? '');
  const amount = (value: number) =>
    t('insights:habit.values.amount', { value: decimal(value, locale), unit }).trim();
  const series = useMemo(
    () =>
      valueSeries(detail.history).map((entry) => ({
        key: entry.day,
        value: entry.value,
        label: shortDay(entry.day, locale),
      })),
    [detail.history, locale],
  );
  const best = detail.weekdays.reduce<number | null>((top, entry) => {
    if (entry.rate === null) return top;
    const current = top === null ? null : detail.weekdays.find((item) => item.weekday === top);
    return current && (current.rate ?? 0) >= entry.rate ? top : entry.weekday;
  }, null);

  return (
    <div className="flex flex-col gap-6 pt-1">
      <div className="flex gap-2">
        <Figure
          label={t('insights:habit.streak')}
          value={
            <span className={cn('flex items-center gap-1', streak.current > 0 && 'text-xp')}>
              <Icon name="flame" size={16} />
              {t(`common:units.${streak.unit}`, { count: streak.current })}
            </span>
          }
        />
        <Figure
          label={t('insights:habit.bestStreak')}
          value={t(`common:units.${streak.unit}`, { count: streak.best })}
        />
        <Figure
          label={t('insights:habit.completion')}
          value={completion.rate === null ? '–' : `${percent(completion.rate)}%`}
          note={
            completion.rate === null
              ? undefined
              : t(`insights:habits.${completion.unit}`, {
                  done: completion.done,
                  scheduled: completion.scheduled,
                })
          }
        />
      </div>

      <section>
        <h3 className="eyebrow mb-3">{t('insights:habit.history')}</h3>
        <HabitCalendar history={detail.history} days={detail.days} weekly={habit.kind === 'weekly'} />
      </section>

      <section>
        <h3 className="eyebrow mb-3">{t('insights:weekdays.title')}</h3>
        <WeekdayColumns weekdays={detail.weekdays} best={best} height={72} />
      </section>

      {values && values.daysLogged > 0 ? (
        <section>
          <h3 className="eyebrow mb-3">{t('insights:habit.values.title')}</h3>
          <AreaChart
            points={series}
            tone="accent"
            height={140}
            formatValue={amount}
            columns={{ label: t('insights:xp.day'), value: unit || t('insights:habit.values.total') }}
            summary={t('insights:habit.values.summary', {
              total: formatNumber(values.total, locale),
              unit,
              days: values.daysLogged,
              average: decimal(values.average, locale),
              best: formatNumber(values.best, locale),
            })}
          />
          <div className="mt-3 flex gap-2">
            <Figure
              label={t('insights:habit.values.total')}
              value={formatNumber(values.total, locale)}
              note={unit}
            />
            <Figure
              label={t('insights:habit.values.average')}
              value={decimal(values.average, locale)}
              note={unit}
            />
            <Figure
              label={t('insights:habit.values.best')}
              value={formatNumber(values.best, locale)}
              note={unit}
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}

/** One habit in depth, in a bottom sheet: streaks, completion, the calendar of the period, the weekday profile and, for count and timed habits, the values logged. */
export function HabitInsightSheet({ habit, open, days, onClose }: HabitInsightSheetProps) {
  const { t } = useTranslation();
  const query = useHabitInsights(open && habit ? habit.id : null, days);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={habit?.name ?? ''}
      description={t('insights:habit.period', { days })}
      closeLabel={t('common:actions.close')}
    >
      {query.data ? (
        <Detail detail={query.data} />
      ) : query.isError ? (
        <div className="flex flex-col items-center gap-4 py-10 text-center">
          <p className="text-sm text-dim">{errorMessage(t, query.error)}</p>
          <Button onClick={() => void query.refetch()}>{t('common:actions.retry')}</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4 pt-1" aria-busy="true">
          <Skeleton className="h-[74px]" />
          <Skeleton className="h-44" />
          <Skeleton className="h-28" />
        </div>
      )}
    </Sheet>
  );
}
