import type { LifeArea, WheelAssessment } from '@ascend/contracts';
import { daysBetween } from '@ascend/domain';
import { useTranslation } from 'react-i18next';
import { formatDay } from '@/lib/format';
import { Button, Icon, Radar } from '@/ui';
import { areaColor } from '../group';
import { isStale, radarData, scoresOf } from './assessment';

export interface WheelHeroProps {
  /** Active areas, in wheel order. */
  areas: LifeArea[];
  /** Newest first. */
  assessments: WheelAssessment[];
  today: string;
  onAssess: () => void;
  onManageAreas: () => void;
  onSetGoal: (areaId: string) => void;
  /** Areas that already have an active goal: they are not suggested again. */
  areasWithGoals: ReadonlySet<string>;
}

/**
 * The one luminous element of the Goals tab: the latest wheel over the previous one. Tapping it runs
 * the assessment; under it, the two lowest areas that still have no goal.
 */
export function WheelHero({
  areas,
  assessments,
  today,
  onAssess,
  onManageAreas,
  onSetGoal,
  areasWithGoals,
}: WheelHeroProps) {
  const { t, i18n } = useTranslation();
  const [latest, previous] = assessments;
  const scores = scoresOf(latest);
  const { axes, series } = radarData(areas, scores, previous ? scoresOf(previous) : null, {
    current: t('goals:wheel.seriesNow'),
    previous: t('goals:wheel.seriesBefore'),
  });
  const stale = isStale(latest?.day, today);
  const ago = latest ? daysBetween(latest.day, today) : 0;
  const change =
    latest?.average != null && previous?.average != null
      ? Math.round((latest.average - previous.average) * 10) / 10
      : null;
  const format = (value: number) =>
    new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
      value,
    );
  const suggestions = (latest?.lowest ?? [])
    .filter((id) => !areasWithGoals.has(id))
    .flatMap((id) => areas.find((area) => area.id === id) ?? []);

  return (
    <section aria-labelledby="wheel-title" className="flex flex-col items-center">
      <div className="flex w-full items-start justify-between gap-3 px-1">
        <div className="min-w-0">
          <h2 id="wheel-title" className="eyebrow">
            {t('goals:wheel.title')}
          </h2>
          <p className="mt-1 truncate text-sm text-dim">
            {latest
              ? ago === 0
                ? t('goals:wheel.assessedToday')
                : t('goals:wheel.assessedAgo', {
                    count: ago,
                    day: formatDay(latest.day, i18n.language, { month: 'short', day: 'numeric' }),
                  })
              : t('goals:wheel.never')}
          </p>
        </div>
        <button
          type="button"
          onClick={onManageAreas}
          className="-my-1 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-control px-2 text-xs font-medium text-dim hover:text-ink"
        >
          <Icon name="grid" size={16} />
          {t('goals:wheel.manageAreas')}
        </button>
      </div>

      {/*
        The wheel is the way into the assessment, but it is not wrapped in the button: a button flattens
        what it contains, which would hide the chart's text alternative (the scores per area). The button
        lies over the chart instead, with a name of its own and no text to disagree with.
      */}
      <div className="relative mt-1 transition-transform duration-180 ease-out has-[:active]:scale-[0.985]">
        <Radar
          axes={axes}
          series={
            latest
              ? series
              : [{ key: 'empty', label: t('goals:wheel.seriesNow'), values: areas.map(() => 0) }]
          }
          size={332}
          summary={latest ? t('goals:wheel.summary') : t('goals:wheel.never')}
        />
        <button
          type="button"
          onClick={onAssess}
          aria-label={t('goals:wheel.tapToAssess')}
          className="absolute inset-0 rounded-full outline-offset-4"
        />
      </div>

      {latest?.average != null ? (
        <p className="-mt-1 flex items-baseline gap-2">
          <span className="num text-[34px] font-medium leading-none text-ink">{format(latest.average)}</span>
          <span className="text-sm text-dim">{t('goals:wheel.average')}</span>
          {change ? (
            <span
              className={
                change > 0 ? 'num text-sm font-medium text-success' : 'num text-sm font-medium text-danger'
              }
            >
              {t(change > 0 ? 'goals:wheel.changeUp' : 'goals:wheel.changeDown', {
                value: format(Math.abs(change)),
              })}
            </span>
          ) : null}
        </p>
      ) : null}

      <Button
        variant={stale ? 'primary' : 'glass'}
        size={stale ? 'lg' : 'md'}
        icon="compass"
        className="mt-4"
        onClick={onAssess}
      >
        {latest
          ? stale
            ? t('goals:wheel.reassessDue')
            : t('goals:wheel.reassess')
          : t('goals:wheel.assess')}
      </Button>

      {suggestions.length > 0 ? (
        <div className="mt-5 w-full">
          <p className="eyebrow mb-2 px-1">{t('goals:wheel.focus')}</p>
          <ul className="grid grid-cols-2 gap-2">
            {suggestions.map((area) => {
              const color = areaColor(area.color);
              return (
                <li key={area.id}>
                  <button
                    type="button"
                    onClick={() => onSetGoal(area.id)}
                    className="glass flex min-h-16 w-full items-center gap-2.5 rounded-card px-3 py-2.5 text-left transition-[transform,background-color] duration-180 ease-out hover:bg-glass-hover active:scale-[0.985]"
                  >
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-control"
                      style={{ color, backgroundColor: `color-mix(in oklab, ${color} 14%, transparent)` }}
                      aria-hidden="true"
                    >
                      <Icon name={area.icon} size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-1.5">
                        <span className="truncate text-sm font-medium text-ink">{area.name}</span>
                        <span className="num text-xs text-dim">{scores[area.id]}</span>
                      </span>
                      <span className="block truncate text-xs text-accent">
                        {t('goals:wheel.setGoalHere')}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
