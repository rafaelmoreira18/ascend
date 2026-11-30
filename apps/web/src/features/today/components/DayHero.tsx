import { levelTitleKey } from '@ascend/domain';
import { useTranslation } from 'react-i18next';
import type { Today } from '@/api/types';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { AscentMark, Card, CountUp, Icon, ProgressBar, ProgressRing } from '@/ui';

/**
 * The hero of Today and the one luminous element of the screen: the day ring (done / scheduled), with
 * the level, the XP inside the level and the run of perfect days underneath it as a quiet readout.
 */
export function DayHero({ today }: { today: Today }) {
  const { t, i18n } = useTranslation();
  const { summary, progress } = today;
  const fraction = summary.scheduled > 0 ? summary.done / summary.scheduled : 0;
  const number = (value: number) => formatNumber(value, i18n.language);
  const toNext = Math.max(0, progress.levelSize - progress.levelXp);

  return (
    <section aria-label={t('today:hero.label')} className="flex flex-col items-center">
      <ProgressRing
        value={fraction}
        size={248}
        stroke={12}
        ticks={60}
        label={
          summary.scheduled > 0
            ? t('today:hero.ring', { done: summary.done, total: summary.scheduled })
            : t('today:hero.nothingScheduled')
        }
      >
        {summary.scheduled > 0 ? (
          <>
            <p
              className="num flex items-baseline text-2xl font-medium leading-none text-ink"
              aria-hidden="true"
            >
              <CountUp
                value={summary.done}
                duration={0.5}
                className={cn(summary.perfectDay && 'text-aurora')}
              />
              <span className="ml-1 text-lg text-faint">/{summary.scheduled}</span>
            </p>
            <p className={cn('eyebrow mt-3', summary.perfectDay && 'text-accent')} aria-hidden="true">
              {summary.perfectDay ? t('today:hero.perfect') : t('today:hero.done')}
            </p>
          </>
        ) : (
          <p className="eyebrow max-w-28 text-center" aria-hidden="true">
            {t('today:hero.nothingScheduled')}
          </p>
        )}
      </ProgressRing>

      <Card className="mt-5 w-full">
        <div className="flex items-center gap-3">
          <AscentMark size={40} progress={progress.fraction} />
          <div className="min-w-0 flex-1">
            <p className="eyebrow">{t('common:progress.level', { level: progress.level })}</p>
            <p className="truncate font-display text-lg font-medium leading-tight text-ink">
              {t(`common:levels.${levelTitleKey(progress.level)}`)}
            </p>
          </div>
          <div
            className="text-right"
            aria-label={t('today:hero.streakLabel', { count: summary.dayStreak })}
            role="img"
          >
            <p
              className={cn(
                'num flex items-center justify-end gap-1 text-lg font-medium leading-tight',
                summary.dayStreak > 0 ? 'text-xp' : 'text-faint',
              )}
            >
              <Icon name="flame" size={18} />
              <CountUp value={summary.dayStreak} duration={0.5} />
            </p>
            <p className="eyebrow">{t('today:hero.streak', { count: summary.dayStreak })}</p>
          </div>
        </div>
        <ProgressBar
          className="mt-4"
          tone="xp"
          value={progress.fraction}
          label={t('common:progress.xpOf', {
            value: number(progress.levelXp),
            total: number(progress.levelSize),
            next: progress.level + 1,
          })}
        />
        <div className="mt-2 flex items-baseline justify-between text-xs" aria-hidden="true">
          <span className="num font-medium text-xp">
            <CountUp value={progress.xp} format={number} />{' '}
            <span className="font-normal">{t('common:progress.unit')}</span>
          </span>
          <span className="num text-faint">
            {t('today:hero.toNext', { value: number(toNext), next: progress.level + 1 })}
          </span>
        </div>
      </Card>
    </section>
  );
}
