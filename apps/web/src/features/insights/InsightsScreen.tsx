import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { errorMessage } from '@/lib/errors';
import { Button, EmptyState, Heatmap, Segmented, Skeleton } from '@/ui';
import { PERIODS, useGoalsPace, useHeatmap, useOverview, useWheel, type Period } from './api';
import { CompletionHero } from './components/CompletionHero';
import { EffortCard } from './components/EffortCard';
import { GoalsPaceCard } from './components/GoalsPaceCard';
import { HabitInsightSheet } from './components/HabitInsightSheet';
import { HabitsCard } from './components/HabitsCard';
import { WheelCard } from './components/WheelCard';
import { XpCard } from './components/XpCard';
import { YearCard } from './components/YearCard';
import { shortDay, shortMonth } from './format';
import { isBlank } from './model';

type PeriodKey = `${Period}`;

function Loading() {
  return (
    <div className="grid gap-4 rail:grid-cols-2" aria-busy="true">
      <Skeleton className="h-[300px] rounded-card" />
      <Skeleton className="h-[300px] rounded-card" />
      <Skeleton className="h-[220px] rounded-card rail:col-span-2" />
    </div>
  );
}

/**
 * Insights: the period switch, then one card per question. A phone gets a single column; from 900 px the
 * screen breaks out of the shell's phone-wide column into two columns, up to 960 px.
 */
export function InsightsScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const locale = i18n.language;
  const [days, setDays] = useState<Period>(30);
  const [year, setYear] = useState<number | null>(null);
  const [sheet, setSheet] = useState<{ habitId: string | null; open: boolean }>({
    habitId: null,
    open: false,
  });

  const overview = useOverview(days);
  const heatmap = useHeatmap(year);
  const wheel = useWheel(days);
  const goals = useGoalsPace();

  const options = PERIODS.map((value) => ({
    value: String(value) as PeriodKey,
    label: t('insights:period.days', { count: value }),
  }));
  const data = overview.data;
  const blank = data !== undefined && !heatmap.isPending && isBlank(data, heatmap.data);
  const openHabit = data?.habits.find((habit) => habit.id === sheet.habitId) ?? null;

  return (
    <div className="flex flex-col gap-4 rail:relative rail:left-1/2 rail:w-[min(960px,calc(100vw_-_var(--rail-w)_-_64px))] rail:-translate-x-1/2">
      <div className="flex flex-col gap-2 rail:flex-row rail:items-center rail:justify-between">
        <Segmented
          value={String(days) as PeriodKey}
          options={options}
          onChange={(value) => setDays(Number(value) as Period)}
          label={t('insights:period.label')}
          className="rail:w-80"
        />
        {data ? (
          <p className="num px-1 text-xs text-faint">
            {t('insights:period.range', { from: shortDay(data.from, locale), to: shortDay(data.to, locale) })}
          </p>
        ) : null}
      </div>

      {overview.isPending ? (
        <Loading />
      ) : overview.isError || !data ? (
        <EmptyState
          icon="offline"
          title={t('common:routeError.title')}
          action={<Button onClick={() => void overview.refetch()}>{t('common:actions.retry')}</Button>}
        >
          {errorMessage(t, overview.error)}
        </EmptyState>
      ) : (
        <>
          {blank ? (
            <EmptyState
              icon="bars"
              title={t('insights:blank.title')}
              className="glass rounded-card"
              art={
                heatmap.data ? (
                  <div className="w-[min(100vw-96px,420px)] opacity-80">
                    <Heatmap
                      from={heatmap.data.from}
                      to={heatmap.data.to}
                      values={{}}
                      summary={t('insights:blank.title')}
                      decorative
                      formatMonth={(month) => shortMonth(month, locale)}
                    />
                  </div>
                ) : undefined
              }
              action={
                <Button variant="primary" iconRight="arrow-right" onClick={() => void navigate('/today')}>
                  {t('insights:blank.action')}
                </Button>
              }
            >
              {t('insights:blank.body')}
            </EmptyState>
          ) : (
            <div className="grid gap-4 rail:grid-cols-2">
              <CompletionHero overview={data} />
              <XpCard overview={data} />
              <YearCard
                heatmap={heatmap.data}
                year={year}
                onYearChange={setYear}
                className="rail:col-span-2"
              />
            </div>
          )}

          {/* One column on a phone, in reading order; two independent columns from 900 px, so a tall card never leaves a hole beside it. */}
          <div className="flex flex-col gap-4 rail:grid rail:grid-cols-2 rail:items-start">
            <div className="contents rail:flex rail:min-w-0 rail:flex-col rail:gap-4">
              {wheel.data ? (
                <WheelCard key={wheel.data.assessments.length} wheel={wheel.data} className="order-1" />
              ) : wheel.isPending ? (
                <Skeleton className="order-1 h-[420px] rounded-card" />
              ) : null}
              {!blank && goals.data ? <GoalsPaceCard goals={goals.data} className="order-3" /> : null}
            </div>
            {blank ? null : (
              <div className="contents rail:flex rail:min-w-0 rail:flex-col rail:gap-4">
                {wheel.data ? <EffortCard wheel={wheel.data} className="order-2" /> : null}
                <HabitsCard
                  overview={data}
                  onOpen={(habitId) => setSheet({ habitId, open: true })}
                  className="order-4"
                />
              </div>
            )}
          </div>
        </>
      )}

      <HabitInsightSheet
        habit={openHabit}
        open={sheet.open && openHabit !== null}
        days={days}
        onClose={() => setSheet((current) => ({ ...current, open: false }))}
      />
    </div>
  );
}
