import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { todayQuery } from '@/api/queries';
import type { Me } from '@/api/types';
import { HabitRow } from '@/features/habits/components/HabitRow';
import { useLogHabit } from '@/features/habits/useLogHabit';
import { useCurrentDay } from '@/lib/day';
import { Icon, Sheet, Skeleton, type IconName } from '@/ui';

interface Props {
  open: boolean;
  onClose: () => void;
  me: Me;
}

/**
 * Quick log, reachable from every tab: check what is still open today, start the morning session, or
 * jump to where a task is added.
 */
export default function QuickLogSheet({ open, onClose, me }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const day = useCurrentDay(me.timezone);
  const today = useQuery({ ...todayQuery(day), enabled: open });
  const log = useLogHabit(day);

  const scheduled = today.data?.habits.filter((habit) => habit.today.scheduled) ?? [];
  // The list is decided when the sheet opens: a habit checked here stays in place, checked, instead of
  // jumping away from under the thumb.
  const [listed, setListed] = useState<string[] | null>(null);
  if (!open && listed !== null) setListed(null);
  if (open && today.data && listed === null) {
    setListed(scheduled.filter((habit) => habit.today.status !== 'done').map((habit) => habit.id));
  }
  const rows = scheduled.filter((habit) => listed?.includes(habit.id));
  const go = (path: string) => {
    onClose();
    void navigate(path);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('common:quickLog.title')}
      description={t('common:quickLog.subtitle')}
      closeLabel={t('common:actions.close')}
    >
      <section aria-labelledby="quick-habits">
        <h3 id="quick-habits" className="eyebrow mb-2 px-1">
          {t('common:quickLog.habitsTitle')}
        </h3>
        {today.isPending || listed === null ? (
          <div className="flex flex-col gap-2" aria-busy="true">
            <Skeleton className="h-[72px] rounded-card" />
            <Skeleton className="h-[72px] rounded-card" />
          </div>
        ) : scheduled.length === 0 ? (
          <p className="glass rounded-card px-4 py-4 text-sm text-dim">{t('common:quickLog.noHabits')}</p>
        ) : rows.length === 0 ? (
          <p className="glass flex items-center gap-3 rounded-card px-4 py-4 text-sm text-dim">
            <Icon name="check" size={18} className="text-accent" />
            {t('common:quickLog.allDone')}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map((habit) => (
              <HabitRow key={habit.id} habit={habit} onLog={log} />
            ))}
          </ul>
        )}
      </section>

      <ul className="mt-5 flex flex-col gap-2">
        {!today.data?.morning.completed ? (
          <Action
            icon="sunrise"
            title={t('common:quickLog.startMorning')}
            hint={t('common:quickLog.startMorningHint')}
            onClick={() => go('/morning')}
          />
        ) : null}
        <Action
          icon="flag"
          title={t('common:quickLog.addTask')}
          hint={t('common:quickLog.addTaskHint')}
          onClick={() => go('/goals?task=new')}
        />
      </ul>
    </Sheet>
  );
}

function Action({
  icon,
  title,
  hint,
  onClick,
}: {
  icon: IconName;
  title: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="glass flex min-h-16 w-full items-center gap-3 rounded-card px-3 py-2.5 text-left transition-[transform,background-color] duration-180 ease-out hover:bg-glass-hover active:scale-[0.985]"
      >
        <span
          className="flex size-11 shrink-0 items-center justify-center rounded-control bg-glass-hover text-dim"
          aria-hidden="true"
        >
          <Icon name={icon} size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-ink">{title}</span>
          <span className="block truncate text-sm text-dim">{hint}</span>
        </span>
        <Icon name="chevron-right" size={18} className="text-faint" />
      </button>
    </li>
  );
}
