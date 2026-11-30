import type { InsightsOverview } from '@ascend/contracts';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '@/lib/format';
import { AreaChart } from '@/ui';
import { shortDay } from '../format';
import { Quiet, Section } from './Section';

/** XP earned per day over the period, as an area chart that can be scrubbed day by day. */
export function XpCard({ overview }: { overview: InsightsOverview }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const number = (value: number) => formatNumber(value, locale);
  const xpLabel = (value: number) => t('common:progress.xp', { value: number(Math.round(value)) });

  const points = useMemo(
    () =>
      overview.series.map((entry) => ({
        key: entry.day,
        value: entry.xp,
        label: shortDay(entry.day, locale),
      })),
    [overview.series, locale],
  );
  const best = overview.series.reduce((top, entry) => (entry.xp > top.xp ? entry : top), overview.series[0]!);

  return (
    <Section
      title={t('insights:xp.title')}
      aside={<p className="num text-sm font-medium text-xp">{xpLabel(overview.xp.total)}</p>}
    >
      {overview.xp.total === 0 ? (
        <Quiet>{t('insights:xp.empty')}</Quiet>
      ) : (
        <>
          <AreaChart
            points={points}
            formatValue={xpLabel}
            columns={{ label: t('insights:xp.day'), value: t('common:progress.unit') }}
            summary={t('insights:xp.summary', {
              total: number(overview.xp.total),
              days: overview.days,
              average: number(overview.xp.dailyAverage),
              bestDay: shortDay(best.day, locale),
              best: number(best.xp),
            })}
          />
          <p className="mt-3 text-xs text-faint">
            {t('insights:xp.before', { value: number(overview.xp.previous), days: overview.days })}
          </p>
        </>
      )}
    </Section>
  );
}
