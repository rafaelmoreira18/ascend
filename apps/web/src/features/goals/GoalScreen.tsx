import { useCallback, useState } from 'react';
import type { GoalDetail, Task } from '@ascend/contracts';
import { XP } from '@ascend/domain';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { isApiError } from '@/api/client';
import { useMe } from '@/api/session';
import { GoalVision } from '@/features/vision/GoalVision';
import { useCurrentDay } from '@/lib/day';
import { formatDay } from '@/lib/format';
import { Button, Chip, EmptyState, Icon, ProgressBar, Skeleton, toast } from '@/ui';
import { goalKeys, goalsError, useGoal, useGoalTransition, useLifeAreas, useUpdateTask } from './api';
import { AchieveCelebration } from './components/AchieveCelebration';
import { GoalFormSheet } from './components/GoalFormSheet';
import { LinkedHabits } from './components/LinkedHabits';
import { TaskComposer } from './components/TaskComposer';
import { TaskRow } from './components/TaskRow';
import { TaskSheet } from './components/TaskSheet';
import { areaColor } from './group';
import { reorderInDetail } from './optimistic';
import { deadlineLabel } from './tasks';
import { useToggleTask } from './useToggleTask';

/**
 * One goal: the purpose quoted large (it is what the person needs to read on a hard day), the result
 * and the deadline, the tasks, the habits that feed it, and the way to close it.
 */
export function GoalScreen() {
  const { id = '' } = useParams();
  const { t, i18n } = useTranslation();
  const me = useMe();
  const client = useQueryClient();
  const today = useCurrentDay(me?.timezone ?? 'UTC');
  const goal = useGoal(id);
  const areas = useLifeAreas();
  const toggle = useToggleTask(today);
  const transition = useGoalTransition();
  const updateTask = useUpdateTask();
  const [editing, setEditing] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [arranging, setArranging] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const endCelebration = useCallback(() => setCelebrating(false), []);

  if (goal.isPending) return <GoalSkeleton />;
  if (!goal.data) {
    const missing = isApiError(goal.error) && goal.error.status === 404;
    return (
      <EmptyState
        icon={missing ? 'flag' : 'offline'}
        title={missing ? t('goals:detail.missingTitle') : t('common:routeError.title')}
        action={
          missing ? (
            <BackLink />
          ) : (
            <Button onClick={() => void goal.refetch()}>{t('common:actions.retry')}</Button>
          )
        }
      >
        {missing ? t('goals:detail.missingBody') : goalsError(t, goal.error)}
      </EmptyState>
    );
  }

  const data = goal.data;
  const area = areas.data?.find((item) => item.id === data.lifeAreaId) ?? null;
  const color = areaColor(area?.color);
  const deadline = data.status === 'active' ? deadlineLabel(data.targetDate, today) : null;

  const act = (action: 'achieve' | 'archive' | 'reopen') => {
    transition.mutate(
      { id: data.id, action },
      {
        onSuccess: (result) => {
          client.setQueryData<GoalDetail>(goalKeys.detail(data.id), (current) =>
            current ? { ...current, status: result.status, achievedAt: result.achievedAt } : current,
          );
          if (action === 'achieve') setCelebrating(true);
          else toast(t(`goals:toasts.${action}`), { tone: 'success' });
        },
      },
    );
  };

  const move = (task: Task, by: -1 | 1) => {
    const index = data.tasks.findIndex((item) => item.id === task.id);
    const position = index + by;
    if (index === -1 || position < 0 || position >= data.tasks.length) return;
    client.setQueryData<GoalDetail>(goalKeys.detail(data.id), (current) =>
      current ? reorderInDetail(current, task.id, position) : current,
    );
    updateTask.mutate({ id: task.id, patch: { position } });
  };

  return (
    <article className="flex flex-col gap-7">
      <header>
        <BackLink />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {area ? (
            <span
              className="inline-flex min-h-6 items-center gap-1.5 rounded-full border px-3 text-xs font-medium text-ink"
              style={{ borderColor: `color-mix(in oklab, ${color} 35%, transparent)` }}
            >
              {/* The hue marks the area on the icon and the border; as 12 px text it would not reach AA. */}
              <span className="flex" style={{ color }}>
                <Icon name={area.icon} size={14} />
              </span>
              {area.name}
            </span>
          ) : null}
          {data.status === 'achieved' ? (
            <Chip tone="success" icon="check">
              {t('goals:status.achieved')}
            </Chip>
          ) : data.status === 'archived' ? (
            <Chip icon="archive">{t('goals:status.archived')}</Chip>
          ) : deadline ? (
            <Chip tone={deadline.tone} icon="calendar">
              {t(`goals:card.${deadline.key}`, { count: deadline.count })}
            </Chip>
          ) : null}
        </div>
        <h2 className="mt-3 font-display text-[28px] font-medium leading-tight tracking-tight text-ink">
          {data.title}
        </h2>
      </header>

      <figure className="relative m-0 pl-5">
        <span className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-aurora" aria-hidden="true" />
        <figcaption className="eyebrow mb-2">{t('goals:detail.purpose')}</figcaption>
        <blockquote className="m-0 font-display text-[22px] font-medium leading-snug tracking-tight text-ink">
          {t('goals:detail.quote', { text: data.purpose })}
        </blockquote>
      </figure>

      <section className="glass rounded-card p-4" aria-labelledby="goal-result">
        <h3 id="goal-result" className="eyebrow mb-1.5">
          {t('goals:detail.result')}
        </h3>
        <p className="text-ink">{data.result}</p>
        {data.targetDate ? (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-dim">
            <Icon name="calendar" size={14} />
            {t('goals:detail.by', { day: formatDay(data.targetDate, i18n.language, { dateStyle: 'long' }) })}
          </p>
        ) : null}
        <div className="mt-4 flex items-center gap-3">
          <ProgressBar
            value={data.progress}
            tone="aurora"
            size="md"
            label={t('goals:card.progress', { done: data.taskDone, total: data.taskTotal })}
            className="flex-1"
          />
          <span className="num text-sm font-medium text-ink">
            {t('goals:card.percent', { value: Math.round(data.progress * 100) })}
          </span>
        </div>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-dim">
          <span>
            {data.taskTotal > 0
              ? t('goals:card.tasks', { done: data.taskDone, total: data.taskTotal })
              : t('goals:card.noTasks')}
          </span>
          {data.habitRate !== null ? (
            <span>{t('goals:card.habitRate', { value: Math.round(data.habitRate * 100) })}</span>
          ) : null}
        </p>
      </section>

      <section aria-labelledby="goal-tasks">
        <div className="mb-2 flex items-center justify-between px-1">
          <h3 id="goal-tasks" className="eyebrow">
            {t('goals:tasks.title')}
          </h3>
          {data.tasks.length > 1 ? (
            <button
              type="button"
              aria-pressed={arranging}
              onClick={() => setArranging((value) => !value)}
              className="-my-2 inline-flex min-h-11 items-center rounded-control px-2 text-xs font-medium text-dim hover:text-ink"
            >
              {arranging ? t('common:actions.done') : t('goals:tasks.arrange')}
            </button>
          ) : null}
        </div>
        {data.tasks.length === 0 ? (
          <p className="glass mb-2 rounded-card px-4 py-4 text-sm text-dim">{t('goals:tasks.empty')}</p>
        ) : (
          <ul className="mb-2 flex flex-col gap-2">
            {data.tasks.map((task, index) => (
              <TaskRow
                key={task.id}
                task={task}
                today={today}
                arranging={arranging}
                first={index === 0}
                last={index === data.tasks.length - 1}
                onMove={move}
                onEdit={setEditingTask}
                onToggle={(item) => toggle({ id: item.id, goalId: item.goalId, done: Boolean(item.doneAt) })}
              />
            ))}
          </ul>
        )}
        <TaskComposer goalId={data.id} today={today} />
      </section>

      <LinkedHabits habits={data.habits} />

      <GoalVision goalId={data.id} />

      <footer className="flex flex-col gap-2">
        {data.status === 'active' ? (
          <>
            <Button
              variant="primary"
              size="lg"
              block
              icon="mountain"
              loading={transition.isPending && transition.variables?.action === 'achieve'}
              onClick={() => act('achieve')}
            >
              {t('goals:detail.achieve', { value: XP.goalAchieved })}
            </Button>
            <div className="flex gap-2">
              <Button block icon="pen" onClick={() => setEditing(true)}>
                {t('goals:detail.edit')}
              </Button>
              <Button block variant="ghost" icon="archive" onClick={() => act('archive')}>
                {t('goals:detail.archive')}
              </Button>
            </div>
          </>
        ) : (
          <Button block size="lg" icon="restore" loading={transition.isPending} onClick={() => act('reopen')}>
            {t('goals:detail.reopen')}
          </Button>
        )}
        {data.status === 'achieved' ? (
          <p className="px-1 text-center text-xs text-faint">
            {t('goals:detail.reopenHint', { value: XP.goalAchieved })}
          </p>
        ) : null}
      </footer>

      <GoalFormSheet
        open={editing}
        onClose={() => setEditing(false)}
        areas={(areas.data ?? []).filter((item) => !item.archivedAt || item.id === data.lifeAreaId)}
        goal={data}
      />
      <TaskSheet task={editingTask} onClose={() => setEditingTask(null)} />
      {celebrating ? <AchieveCelebration title={data.title} onDone={endCelebration} /> : null}
    </article>
  );
}

function BackLink() {
  const { t } = useTranslation();
  return (
    <Link
      to="/goals"
      className="-ml-1.5 inline-flex min-h-11 items-center gap-1 rounded-control pr-3 text-sm font-medium text-dim hover:text-ink"
    >
      <Icon name="chevron-left" size={18} />
      {t('goals:detail.back')}
    </Link>
  );
}

function GoalSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-24 rounded-card" />
      <Skeleton className="h-32 rounded-card" />
      <Skeleton className="h-16 rounded-card" />
      <Skeleton className="h-16 rounded-card" />
    </div>
  );
}
