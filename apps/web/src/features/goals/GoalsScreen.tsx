import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { useMe } from '@/api/session';
import { useVisionItems } from '@/features/vision/api';
import { VisionLink } from '@/features/vision/VisionLink';
import { useCurrentDay } from '@/lib/day';
import { Button, EmptyState, Icon, Segmented, Skeleton } from '@/ui';
import { goalsError, useAssessments, useGoals, useLifeAreas } from './api';
import { AreasSheet } from './areas/AreasSheet';
import { GoalCard } from './components/GoalCard';
import { GoalFormSheet } from './components/GoalFormSheet';
import { QuickTaskSheet } from './components/QuickTaskSheet';
import { areaColor, countByStatus, goalCovers, groupGoals, type GoalFilter } from './group';
import { AssessmentFlow } from './wheel/AssessmentFlow';
import { WheelHero } from './wheel/WheelHero';

const FILTERS: GoalFilter[] = ['active', 'achieved', 'archived'];

/**
 * The Goals tab: the Life Wheel on top (tap to assess), then the goals grouped by life area. The URL
 * can ask for a sheet (`?new=<areaId>`, `?task=new`, `?assess=1`), which is how the quick log and the
 * onboarding hand over to this screen.
 */
export function GoalsScreen() {
  const { t } = useTranslation();
  const me = useMe();
  const navigate = useNavigate();
  const today = useCurrentDay(me?.timezone ?? 'UTC');
  const [params, setParams] = useSearchParams();
  const areas = useLifeAreas();
  const assessments = useAssessments();
  const goals = useGoals();
  // The pictures come with the vision board; the cards do not wait for them.
  const board = useVisionItems();
  const [filter, setFilter] = useState<GoalFilter>('active');
  const [managing, setManaging] = useState(false);

  const active = useMemo(() => (areas.data ?? []).filter((area) => !area.archivedAt), [areas.data]);
  const all = useMemo(() => goals.data ?? [], [goals.data]);
  const covers = useMemo(() => goalCovers(all, board.data ?? []), [all, board.data]);
  const counts = countByStatus(all);
  const shown = counts[filter] === 0 ? 'active' : filter;
  const sections = groupGoals(
    all.filter((goal) => goal.status === shown),
    areas.data ?? [],
    assessments.data?.[0],
  );
  const activeGoals = all.filter((goal) => goal.status === 'active');
  const areasWithGoals = new Set(activeGoals.flatMap((goal) => goal.lifeAreaId ?? []));

  const newGoal = params.get('new');
  const open = (key: 'new' | 'task' | 'assess', value: string) => {
    setParams({ [key]: value }, { replace: true });
  };
  const closeSheets = () => setParams({}, { replace: true });

  if (areas.isPending || assessments.isPending || goals.isPending) return <GoalsSkeleton />;
  const failed = [areas, assessments, goals].find((query) => query.isError && !query.data);
  if (failed) {
    return (
      <EmptyState
        icon="offline"
        title={t('common:routeError.title')}
        action={
          <Button
            onClick={() => {
              void areas.refetch();
              void assessments.refetch();
              void goals.refetch();
            }}
          >
            {t('common:actions.retry')}
          </Button>
        }
      >
        {goalsError(t, failed.error)}
      </EmptyState>
    );
  }

  const history = assessments.data ?? [];
  const todays = history.find((assessment) => assessment.day === today) ?? null;

  return (
    <div className="flex flex-col gap-8">
      <WheelHero
        areas={active}
        assessments={history}
        today={today}
        areasWithGoals={areasWithGoals}
        onAssess={() => open('assess', '1')}
        onManageAreas={() => setManaging(true)}
        onSetGoal={(areaId) => open('new', areaId)}
      />

      <section aria-labelledby="goals-title">
        <div className="mb-3 flex items-center justify-between gap-3 px-1">
          <h2 id="goals-title" className="eyebrow">
            {t('goals:list.title')}
          </h2>
          {all.length > 0 ? (
            <button
              type="button"
              onClick={() => open('new', '')}
              className="-my-2 inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-sm font-medium text-accent"
            >
              <Icon name="plus" size={18} />
              {t('goals:list.newGoal')}
            </button>
          ) : null}
        </div>

        {counts.achieved + counts.archived > 0 ? (
          <Segmented
            className="mb-4"
            size="sm"
            label={t('goals:list.filter')}
            value={shown}
            onChange={setFilter}
            options={FILTERS.filter((status) => status === 'active' || counts[status] > 0).map((status) => ({
              value: status,
              label: t(`goals:list.filters.${status}`, { count: counts[status] }),
            }))}
          />
        ) : null}

        {sections.length === 0 ? (
          <EmptyState
            icon="mountain"
            title={t('goals:list.emptyTitle')}
            className="glass rounded-card"
            action={
              <Button variant="primary" icon="plus" onClick={() => open('new', '')}>
                {t('goals:list.emptyAction')}
              </Button>
            }
          >
            {t('goals:list.emptyBody')}
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-6">
            {sections.map((section) => (
              <section
                key={section.area?.id ?? 'none'}
                aria-label={section.area?.name ?? t('goals:list.noArea')}
              >
                <div className="mb-2 flex items-center gap-2 px-1">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: areaColor(section.area?.color) }}
                    aria-hidden="true"
                  />
                  <h3 className="text-sm font-medium text-ink">
                    {section.area?.name ?? t('goals:list.noArea')}
                  </h3>
                  {section.score !== null ? (
                    <span className="num text-xs text-dim">
                      {t('goals:wheel.scoreOf', { value: section.score })}
                    </span>
                  ) : null}
                </div>
                <ul className="flex flex-col gap-3">
                  {section.goals.map((goal) => (
                    <GoalCard
                      key={goal.id}
                      goal={goal}
                      area={section.area}
                      today={today}
                      image={covers.get(goal.id)}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </section>

      <VisionLink />

      {params.get('assess') ? (
        <AssessmentFlow
          areas={active}
          current={todays}
          previous={history.find((assessment) => assessment.day !== today) ?? null}
          day={today}
          onClose={closeSheets}
          onSetGoal={(areaId) => open('new', areaId)}
        />
      ) : null}
      <GoalFormSheet
        open={newGoal !== null}
        onClose={closeSheets}
        areas={active}
        areaId={newGoal || null}
        onCreated={(goal) => void navigate(`/goals/${goal.id}`)}
      />
      <QuickTaskSheet
        open={params.get('task') !== null}
        onClose={closeSheets}
        goals={activeGoals}
        today={today}
        onCreateGoal={() => open('new', '')}
      />
      <AreasSheet open={managing} onClose={() => setManaging(false)} areas={areas.data ?? []} />
    </div>
  );
}

function GoalsSkeleton() {
  return (
    <div className="flex flex-col items-center gap-6" aria-busy="true">
      <Skeleton className="size-[300px] rounded-full" />
      <Skeleton className="h-12 w-48" />
      <div className="flex w-full flex-col gap-3">
        <Skeleton className="h-44 rounded-card" />
        <Skeleton className="h-44 rounded-card" />
      </div>
    </div>
  );
}
