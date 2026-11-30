import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { todayQuery } from '@/api/queries';
import type { Me } from '@/api/types';
import { HabitRow } from '@/features/habits/components/HabitRow';
import { useLogHabit } from '@/features/habits/useLogHabit';
import { useCurrentDay } from '@/lib/day';
import { Icon, Sheet, Skeleton } from '@/ui';

interface Props {
  open: boolean;
  onClose: () => void;
  me: Me;
}

/**
 * Quick log, reachable from every tab: check what is still open today.
 */
export default function QuickLogSheet({ open, onClose, me }: Props) {
  const { t } = useTranslation();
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
    </Sheet>
  );
}

