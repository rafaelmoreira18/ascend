import type { LifeArea, WheelAssessmentResult } from '@ascend/contracts';
import * as m from 'motion/react-m';
import { useTranslation } from 'react-i18next';
import { timing } from '@/lib/motion';
import { Button, Icon, Radar } from '@/ui';
import { areaColor } from '../group';
import { averageOf, radarData, scoresOf, type Scores } from './assessment';

/** The whole wheel before it is saved: the new shape over the previous one, and room for a note. */
export function AssessmentReview({
  areas,
  scores,
  previous,
  note,
  onNote,
}: {
  areas: LifeArea[];
  scores: Scores;
  previous: Scores | null;
  note: string;
  onNote: (note: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const average = averageOf(areas, scores);
  const before = previous ? averageOf(areas, previous) : null;
  const change = average !== null && before !== null ? Math.round((average - before) * 10) / 10 : null;
  const format = (value: number) =>
    new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
      value,
    );
  const { axes, series } = radarData(areas, scores, previous, {
    current: t('goals:wheel.seriesNow'),
    previous: t('goals:wheel.seriesBefore'),
  });

  return (
    <div className="flex flex-1 flex-col items-center gap-5 py-2">
      <div className="text-center">
        <h2 className="font-display text-[28px] font-medium leading-tight tracking-tight text-ink">
          {t('goals:assess.reviewTitle')}
        </h2>
        <p className="mt-1 text-sm text-dim">
          {previous ? t('goals:assess.reviewCompared') : t('goals:assess.reviewFirst')}
        </p>
      </div>
      <Radar axes={axes} series={series} size={316} summary={t('goals:wheel.summary')} />
      {average !== null ? (
        <p className="flex items-baseline gap-2">
          <span className="num text-[40px] font-medium leading-none text-ink">{format(average)}</span>
          <span className="text-sm text-dim">{t('goals:wheel.average')}</span>
          {change ? (
            <span
              className={
                change > 0 ? 'num text-sm font-medium text-success' : 'num text-sm font-medium text-danger'
              }
            >
              {t(change > 0 ? 'goals:assess.up' : 'goals:assess.down', { value: format(Math.abs(change)) })}
            </span>
          ) : null}
        </p>
      ) : null}
      <label className="w-full">
        <span className="eyebrow mb-2 block">{t('goals:assess.noteLabel')}</span>
        <textarea
          value={note}
          onChange={(event) => onNote(event.target.value)}
          maxLength={2000}
          rows={3}
          placeholder={t('goals:assess.notePlaceholder')}
          className="glass w-full resize-none rounded-control px-4 py-3 text-ink outline-none transition-colors duration-180 placeholder:text-faint focus:border-accent/70"
        />
      </label>
    </div>
  );
}

/** After saving: the XP, and the two lowest areas, each one tap away from a goal. */
export function AssessmentResult({
  areas,
  result,
  onSetGoal,
}: {
  areas: LifeArea[];
  result: WheelAssessmentResult;
  onSetGoal: (areaId: string) => void;
}) {
  const { t } = useTranslation();
  const scores = scoresOf(result);
  const lowest = result.lowest.flatMap((id) => areas.find((area) => area.id === id) ?? []);

  return (
    <div className="flex flex-1 flex-col justify-center gap-7 py-4">
      <div className="text-center">
        <m.span
          className="glass mx-auto mb-4 flex size-16 items-center justify-center rounded-full text-accent"
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={timing.spring}
          aria-hidden="true"
        >
          <Icon name="check" size={30} strokeWidth={2.5} />
        </m.span>
        <h2 className="font-display text-[28px] font-medium leading-tight tracking-tight text-ink">
          {t('goals:assess.savedTitle')}
        </h2>
        <p className="num mt-1 text-lg font-medium text-xp">
          {t('common:progress.xpGain', { value: result.xpAwarded })}
        </p>
      </div>

      {lowest.length > 0 ? (
        <section aria-labelledby="assess-focus">
          <h3 id="assess-focus" className="eyebrow mb-1 px-1">
            {t('goals:assess.focusTitle')}
          </h3>
          <p className="mb-3 px-1 text-sm text-dim">{t('goals:assess.focusBody')}</p>
          <ul className="flex flex-col gap-2">
            {lowest.map((area, index) => {
              const color = areaColor(area.color);
              return (
                <m.li
                  key={area.id}
                  className="glass flex items-center gap-3 rounded-card p-3"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 + index * 0.08, duration: 0.3, ease: timing.ease }}
                >
                  <span
                    className="flex size-11 shrink-0 items-center justify-center rounded-control"
                    style={{ color, backgroundColor: `color-mix(in oklab, ${color} 14%, transparent)` }}
                    aria-hidden="true"
                  >
                    <Icon name={area.icon} size={22} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-ink">{area.name}</span>
                    <span className="num block text-sm text-dim">
                      {t('goals:wheel.scoreOf', { value: scores[area.id] ?? 0 })}
                    </span>
                  </span>
                  <Button
                    size="sm"
                    variant={index === 0 ? 'primary' : 'glass'}
                    icon="flag"
                    onClick={() => onSetGoal(area.id)}
                  >
                    {t('goals:assess.setGoal')}
                  </Button>
                </m.li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
