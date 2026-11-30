import type { InsightsHeatmap } from '@ascend/contracts';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDay, formatNumber, weekdayLabels } from '@/lib/format';
import { Chip, DayHeatmap, Skeleton } from '@/ui';
import { shortMonth } from '../format';
import { heatmapLayers, percent } from '../model';
import { Section } from './Section';

export interface YearCardProps {
  heatmap: InsightsHeatmap | undefined;
  /** `null` is the last twelve months. */
  year: number | null;
  onYearChange: (year: number | null) => void;
  className?: string;
}

/** The years there is something to look at, newest first; empty when the last twelve months cover it all. */
function yearsOf(heatmap: InsightsHeatmap): number[] {
  if (!heatmap.firstDay) return [];
  const first = Number(heatmap.firstDay.slice(0, 4));
  const current = Number(heatmap.to.slice(0, 4));
  if (heatmap.year === null && heatmap.firstDay >= heatmap.from) return [];
  const years: number[] = [];
  for (let value = Math.max(current, heatmap.year ?? current); value >= first; value -= 1) years.push(value);
  return years;
}

/** The year as a calendar heatmap. Tapping a day opens its numbers under the grid. */
export function YearCard({ heatmap, year, onYearChange, className }: YearCardProps) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const number = (value: number) => formatNumber(value, locale);
  const [picked, setPicked] = useState<string | null>(null);
  const layers = useMemo(() => heatmapLayers(heatmap?.days ?? []), [heatmap]);

  const title = year === null ? t('insights:year.title') : String(year);
  if (!heatmap) {
    return (
      <Section title={title} className={className}>
        <Skeleton className="h-[150px]" />
      </Section>
    );
  }

  // A day picked in one year stays picked only while it is on the grid.
  const selected =
    picked && layers.byDay.has(picked) ? picked : heatmap.to >= heatmap.from ? heatmap.to : null;
  const day = selected ? layers.byDay.get(selected) : undefined;
  const years = yearsOf(heatmap);

  return (
    <Section
      title={title}
      className={className}
      aside={
        <p className="num text-xs text-dim">
          <span className="text-ink">{number(heatmap.totals.activeDays)}</span> {t('insights:year.active')}
          {' · '}
          <span className="text-ink">{number(heatmap.totals.perfectDays)}</span>{' '}
          {t('insights:year.perfectDays')}
        </p>
      }
    >
      {years.length > 0 ? (
        <div
          className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4"
          role="group"
          aria-label={t('insights:year.choose')}
        >
          <Chip selected={year === null} onClick={() => onYearChange(null)}>
            {t('insights:year.rolling')}
          </Chip>
          {years.map((value) => (
            <Chip key={value} selected={year === value} onClick={() => onYearChange(value)}>
              {String(value)}
            </Chip>
          ))}
        </div>
      ) : null}

      <DayHeatmap
        from={heatmap.from}
        to={heatmap.to}
        values={layers.values}
        marked={layers.perfect}
        selected={selected}
        onSelect={setPicked}
        formatMonth={(month) => shortMonth(month, locale)}
        weekdays={weekdayLabels(locale)}
        legend={{
          less: t('insights:year.less'),
          more: t('insights:year.more'),
          marked: t('insights:year.perfect'),
        }}
        summary={t('insights:year.summary', {
          active: number(heatmap.totals.activeDays),
          perfect: number(heatmap.totals.perfectDays),
          xp: number(heatmap.totals.xp),
        })}
      />

      {day ? (
        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-hairline pt-4"
          aria-live="polite"
        >
          <div className="min-w-0">
            <p className="text-sm text-ink first-letter:uppercase">{formatDay(day.day, locale)}</p>
            <p className="num mt-0.5 text-xs text-dim">
              {day.scheduled > 0
                ? `${t('insights:year.day.done', { done: day.done, scheduled: day.scheduled })} · ${percent(day.rate)}%`
                : t('insights:year.day.nothing')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {day.perfect ? (
              <Chip tone="accent" icon="star">
                {t('insights:year.perfect')}
              </Chip>
            ) : null}
            <Chip tone={day.xp > 0 ? 'xp' : 'neutral'} icon="bolt">
              {t('common:progress.xp', { value: number(day.xp) })}
            </Chip>
          </div>
        </div>
      ) : null}
    </Section>
  );
}
