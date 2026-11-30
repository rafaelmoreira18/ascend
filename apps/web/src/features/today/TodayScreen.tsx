import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { todayQuery } from '@/api/queries';
import { useMe } from '@/api/session';
import { HabitRow } from '@/features/habits/components/HabitRow';
import { useLogHabit } from '@/features/habits/useLogHabit';
import { VisionLink } from '@/features/vision/VisionLink';
import { useCurrentDay } from '@/lib/day';
import { errorMessage } from '@/lib/errors';
import { Button, EmptyState, Icon, Skeleton } from '@/ui';
import { DayHero } from './components/DayHero';
import { MorningCard } from './components/MorningCard';
import { TaskList } from './components/TaskList';

export function TodayScreen() {
  const { t } = useTranslation();
  const me = useMe();
  const day = useCurrentDay(me?.timezone ?? 'UTC');
  const today = useQuery({ ...todayQuery(day), enabled: Boolean(me) });
  const log = useLogHabit(day);
  const [showOff, setShowOff] = useState(false);

  if (today.isPending) return <TodaySkeleton />;
  if (today.isError && !today.data) {
    return (
      <EmptyState
        icon="offline"
        title={t('common:routeError.title')}
        action={<Button onClick={() => void today.refetch()}>{t('common:actions.retry')}</Button>}
      >
        {errorMessage(t, today.error)}
      </EmptyState>
    );
  }

  const data = today.data;
  const scheduled = data.habits.filter((habit) => habit.today.scheduled);
  const off = data.habits.filter((habit) => !habit.today.scheduled);

  return (
    <div className="flex flex-col gap-6">
      <DayHero today={data} />

      {!data.morning.completed ? <MorningCard /> : null}

      <section aria-labelledby="today-habits">
        <div className="mb-2 flex items-baseline justify-between px-1">
          <h2 id="today-habits" className="eyebrow">
            {t('today:sections.habits')}
          </h2>
          {data.habits.length > 0 ? (
            <Link
              to="/habits"
              className="-my-2 inline-flex min-h-9 items-center text-xs font-medium text-dim hover:text-ink"
            >
              {t('today:sections.manage')}
            </Link>
          ) : null}
        </div>
        {data.habits.length === 0 ? (
          <EmptyState
            icon="repeat"
            title={t('today:empty.title')}
            className="glass rounded-card"
            action={
              <Link
                to="/habits"
                className="inline-flex min-h-12 items-center gap-2 rounded-control bg-aurora px-5 font-semibold text-on-accent glow"
              >
                <Icon name="plus" size={20} />
                {t('today:empty.action')}
              </Link>
            }
          >
            {t('today:empty.body')}
          </EmptyState>
        ) : scheduled.length === 0 ? (
          <p className="glass rounded-card px-4 py-5 text-sm text-dim">{t('today:empty.restDay')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {scheduled.map((habit, index) => (
              <HabitRow
                key={habit.id}
                habit={habit}
                onLog={log}
                className="animate-rise"
                style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}
              />
            ))}
          </ul>
        )}

        {off.length > 0 ? (
          <div className="mt-3">
            <button
              type="button"
              aria-expanded={showOff}
              onClick={() => setShowOff((value) => !value)}
              className="flex min-h-11 w-full items-center justify-between rounded-control px-1 text-left text-xs font-medium text-dim hover:text-ink"
            >
              {t('today:sections.notScheduled', { count: off.length })}
              <Icon
                name="chevron-down"
                size={16}
                className={showOff ? 'rotate-180 transition-transform' : 'transition-transform'}
              />
            </button>
            {showOff ? (
              <ul className="mt-1 flex flex-col gap-2">
                {off.map((habit) => (
                  <HabitRow key={habit.id} habit={habit} onLog={log} muted />
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </section>

      <section aria-labelledby="today-tasks">
        <h2 id="today-tasks" className="eyebrow mb-2 px-1">
          {t('today:sections.tasks')}
        </h2>
        <TaskList tasks={data.tasks} />
      </section>

      <VisionLink />
    </div>
  );
}

function TodaySkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <div className="flex flex-col items-center">
        <Skeleton className="size-[228px] rounded-full" />
        <Skeleton className="mt-5 h-[124px] w-full rounded-card" />
      </div>
      <Skeleton className="h-[76px] rounded-card" />
      <div className="flex flex-col gap-2">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-[72px] rounded-card" />
        ))}
      </div>
    </div>
  );
}
