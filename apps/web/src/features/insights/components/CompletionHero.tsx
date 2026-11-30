import type { InsightsOverview } from '@ascend/contracts';
import { levelTitleKey } from '@ascend/domain';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { AscentMark, Card, CountUp, Icon, ProgressBar, ProgressRing, type IconName } from '@/ui';
import { percent, trendOf, type Trend } from '../model';

const trendStyle: Record<Trend, string> = {
  up: 'text-success',
  down: 'text-danger',
  flat: 'text-dim',
  none: 'text-faint',
};

function Stat({
  icon,
  label,
  value,
  note,
  tone,
}: {
  icon: IconName;
  label: string;
  value: ReactNode;
  note: string;
  tone?: 'xp';
}) {
  return (
    <div className="min-w-0 flex-1">
      <p
        className={cn(
          'num flex items-center gap-1 text-lg font-medium leading-tight',
          tone === 'xp' ? 'text-xp' : 'text-ink',
        )}
      >
        <Icon name={icon} size={16} className={tone === 'xp' ? undefined : 'text-faint'} />
        {value}
      </p>
      <p className="mt-0.5 text-xs leading-tight text-dim">{label}</p>
      <p className="num mt-0.5 text-[11px] leading-tight text-faint">{note}</p>
    </div>
  );
}

/**
 * The hero of Insights and its one luminous element: the completion ring of the period, with its trend
 * against the period before, then the streak, the perfect days, the XP and the level as quiet readouts.
 */
export function CompletionHero({ overview }: { overview: InsightsOverview }) {
  const { t, i18n } = useTranslation();
  const { completion, streak, perfectDays, xp, progress, days } = overview;
  const number = (value: number) => formatNumber(value, i18n.language);
  const trend = trendOf(completion.change);
  const points = Math.abs(percent(completion.change));
  const empty = completion.rate === null;

  return (
    <Card as="section" aria-label={t('insights:completion.title')} className="min-w-0">
      <div className="flex items-center gap-5">
        <ProgressRing
          value={completion.rate ?? 0}
          size={136}
          stroke={10}
          label={
            empty
              ? t('insights:completion.ringEmpty', { days })
              : t('insights:completion.ring', {
                  percent: percent(completion.rate),
                  days,
                  done: completion.done,
                  scheduled: completion.scheduled,
                })
          }
        >
          <p className="num flex items-baseline text-xl font-medium leading-none text-ink" aria-hidden="true">
            {empty ? '–' : <CountUp value={percent(completion.rate)} />}
            <span className="ml-0.5 text-sm text-faint">%</span>
          </p>
          <p className="eyebrow mt-1.5" aria-hidden="true">
            {t('insights:completion.unit')}
          </p>
        </ProgressRing>

        <div className="min-w-0 flex-1">
          <p className="eyebrow">{t('insights:completion.title')}</p>
          <p
            className={cn(
              'mt-2 flex items-center gap-1.5 font-display text-lg font-medium leading-tight',
              trendStyle[trend],
            )}
          >
            {trend === 'up' || trend === 'down' ? (
              <Icon name="arrow-up" size={18} className={trend === 'down' ? 'rotate-180' : undefined} />
            ) : null}
            {t(`insights:completion.trend.${trend}`, { points })}
          </p>
          {trend !== 'none' ? (
            <p className="mt-0.5 text-xs text-faint">{t('insights:completion.versus', { days })}</p>
          ) : null}
          <p className="mt-3 text-sm text-dim">
            {empty
              ? t('insights:completion.none')
              : t('insights:completion.count', {
                  done: number(completion.done),
                  scheduled: number(completion.scheduled),
                })}
          </p>
        </div>
      </div>

      <div className="mt-5 flex gap-3 border-t border-hairline pt-4">
        <Stat
          icon="flame"
          tone={streak.current > 0 ? 'xp' : undefined}
          label={t('insights:stats.streak')}
          value={<CountUp value={streak.current} />}
          note={t('insights:stats.streakBest', { count: streak.best })}
        />
        <Stat
          icon="star"
          label={t('insights:stats.perfect')}
          value={<CountUp value={perfectDays.count} />}
          note={t('insights:stats.perfectBefore', { count: perfectDays.previous })}
        />
        <Stat
          icon="bolt"
          label={t('insights:stats.xp')}
          value={<CountUp value={xp.total} format={number} />}
          note={t('insights:stats.xpAverage', { value: number(xp.dailyAverage) })}
        />
      </div>

      <div className="mt-4 flex items-center gap-3 border-t border-hairline pt-4">
        <AscentMark size={36} progress={progress.fraction} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="truncate text-sm text-ink">
              {t('common:progress.level', { level: progress.level })}
              <span className="text-dim"> · {t(`common:levels.${levelTitleKey(progress.level)}`)}</span>
            </p>
            <p className="num shrink-0 text-xs text-faint">
              {t('insights:stats.toNext', {
                value: number(Math.max(0, progress.levelSize - progress.levelXp)),
                next: progress.level + 1,
              })}
            </p>
          </div>
          <ProgressBar
            className="mt-2"
            tone="xp"
            value={progress.fraction}
            label={t('common:progress.xpOf', {
              value: number(progress.levelXp),
              total: number(progress.levelSize),
              next: progress.level + 1,
            })}
          />
        </div>
      </div>
    </Card>
  );
}
