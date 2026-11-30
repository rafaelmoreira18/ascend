import { learnGoalFraction } from '@ascend/domain';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { todayQuery } from '@/api/queries';
import { useMe } from '@/api/session';
import { useCurrentDay } from '@/lib/day';
import { Icon, ProgressBar } from '@/ui';

/**
 * How far today's listening is from the target of the Learn habit. It reads the habit from Today, the
 * same data the Today tab shows, so both always agree. Nothing is shown when the habit is archived.
 */
export function ListeningGoal() {
  const { t } = useTranslation();
  const me = useMe();
  const day = useCurrentDay(me?.timezone ?? 'UTC');
  const today = useQuery({ ...todayQuery(day), enabled: Boolean(me) });
  const habit = today.data?.habits.find((item) => item.systemKey === 'learn');
  if (!habit) return null;

  const minutes = habit.today.value;
  const done = habit.today.status === 'done';
  const value = t('learn:goal.value', { minutes, target: habit.target });

  return (
    <section aria-label={t('learn:goal.title')} className="glass rounded-card px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="eyebrow">{t('learn:goal.title')}</h2>
        <p className="num text-sm text-ink">{value}</p>
      </div>
      <ProgressBar
        value={learnGoalFraction(minutes * 60, habit.target)}
        label={value}
        tone={done ? 'success' : 'aurora'}
        className="mt-2.5"
      />
      <p className="mt-2 flex items-center gap-1.5 text-xs text-faint">
        {done ? <Icon name="check" size={13} strokeWidth={2.25} className="text-success" /> : null}
        {done ? t('learn:goal.done') : t('learn:goal.hint')}
      </p>
    </section>
  );
}
