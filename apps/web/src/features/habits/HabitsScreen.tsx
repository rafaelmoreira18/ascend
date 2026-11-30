import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { todayQuery } from '@/api/queries';
import { useMe } from '@/api/session';
import type { Habit, HabitKind } from '@/api/types';
import { useCurrentDay } from '@/lib/day';
import { errorMessage } from '@/lib/errors';
import { Button, EmptyState, Icon, Segmented, Skeleton, type SegmentedOption } from '@/ui';
import { useHabits, useRestoreHabit } from './api';
import { HabitListItem } from './components/HabitListItem';
import { HabitFormSheet } from './HabitFormSheet';
import { KINDS, KIND_ICONS } from './kinds';

type Filter = HabitKind | 'all';

export function HabitsScreen() {
  const { t } = useTranslation();
  const me = useMe();
  const day = useCurrentDay(me?.timezone ?? 'UTC');
  const habits = useHabits();
  // Today's logs are usually in the cache already; they make the last dot of each strip exact.
  const today = useQuery({ ...todayQuery(day), enabled: Boolean(me) });
  const restore = useRestoreHabit();

  const [filter, setFilter] = useState<Filter>('all');
  const [form, setForm] = useState<{ open: boolean; habit: Habit | null; templates: boolean }>({
    open: false,
    habit: null,
    templates: false,
  });
  const [showArchived, setShowArchived] = useState(false);

  const { active, archived } = useMemo(() => {
    const all = habits.data ?? [];
    return {
      active: all.filter((habit) => !habit.archivedAt).sort((a, b) => a.position - b.position),
      archived: all.filter((habit) => habit.archivedAt),
    };
  }, [habits.data]);
  const visible = filter === 'all' ? active : active.filter((habit) => habit.kind === filter);
  const logs = useMemo(
    () => new Map(today.data?.habits.map((habit) => [habit.id, habit.today])),
    [today.data],
  );

  const options: SegmentedOption<Filter>[] = [
    { value: 'all', label: t('habits:filter.all') },
    ...KINDS.map((kind) => ({ value: kind, label: t(`habits:kinds.${kind}.name`), icon: KIND_ICONS[kind] })),
  ];
  const openNew = (templates = false) => setForm({ open: true, habit: null, templates });

  return (
    <div className="flex flex-col gap-4 pb-20">
      <Segmented
        value={filter}
        options={options}
        onChange={setFilter}
        label={t('habits:filter.label')}
        scrollable
        className="-mx-4 rounded-none border-x-0 px-4 sm:mx-0 sm:rounded-control sm:border-x sm:px-1"
      />

      {habits.isPending ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          {[0, 1, 2, 3, 4].map((index) => (
            <Skeleton key={index} className="h-[104px] rounded-card" />
          ))}
        </div>
      ) : habits.isError ? (
        <EmptyState
          icon="offline"
          title={t('common:routeError.title')}
          action={<Button onClick={() => void habits.refetch()}>{t('common:actions.retry')}</Button>}
        >
          {errorMessage(t, habits.error)}
        </EmptyState>
      ) : active.length === 0 ? (
        <EmptyState
          icon="repeat"
          title={t('habits:empty.title')}
          action={
            <div className="flex flex-col items-center gap-2">
              <Button variant="primary" icon="plus" onClick={() => openNew()}>
                {t('habits:empty.action')}
              </Button>
              <Button variant="ghost" size="sm" icon="grid" onClick={() => openNew(true)}>
                {t('habits:empty.templates')}
              </Button>
            </div>
          }
        >
          {t('habits:empty.body')}
        </EmptyState>
      ) : visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-dim">
          {t('habits:empty.filtered', { kind: t(`habits:kinds.${filter}.name`) })}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {visible.map((habit) => (
            <HabitListItem
              key={habit.id}
              habit={habit}
              today={day}
              todayLog={logs.get(habit.id)}
              onOpen={(item) => setForm({ open: true, habit: item, templates: false })}
            />
          ))}
        </ul>
      )}

      {archived.length > 0 ? (
        <section className="mt-2">
          <button
            type="button"
            aria-expanded={showArchived}
            onClick={() => setShowArchived((value) => !value)}
            className="flex min-h-11 w-full items-center justify-between rounded-control px-1 text-left"
          >
            <span className="eyebrow">{t('habits:list.archived', { count: archived.length })}</span>
            <Icon
              name="chevron-down"
              size={18}
              className={
                showArchived
                  ? 'rotate-180 text-faint transition-transform'
                  : 'text-faint transition-transform'
              }
            />
          </button>
          {showArchived ? (
            <ul className="mt-1 flex flex-col gap-2">
              {archived.map((habit) => (
                <li
                  key={habit.id}
                  className="glass flex min-h-16 items-center gap-3 rounded-card py-2 pl-3 pr-2 opacity-80"
                >
                  <span
                    className="flex size-10 shrink-0 items-center justify-center rounded-control bg-glass-hover text-faint"
                    aria-hidden="true"
                  >
                    <Icon name={habit.icon} size={20} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-dim">{habit.name}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="restore"
                    loading={restore.isPending && restore.variables === habit.id}
                    onClick={() => restore.mutate(habit.id)}
                    aria-label={t('habits:list.restoreNamed', { name: habit.name })}
                  >
                    {t('habits:list.restore')}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {active.length > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tabbar-h)+var(--safe-bottom)+16px)] z-30 rail:bottom-6 rail:left-[var(--rail-w)]">
          <div className="mx-auto flex w-full max-w-[480px] px-4">
            <Button
              variant="primary"
              size="lg"
              icon="plus"
              className="pointer-events-auto"
              onClick={() => openNew()}
            >
              {t('habits:list.new')}
            </Button>
          </div>
        </div>
      ) : null}

      <HabitFormSheet
        open={form.open}
        habit={form.habit}
        startOnTemplates={form.templates}
        onClose={() => setForm((current) => ({ ...current, open: false }))}
      />
    </div>
  );
}
