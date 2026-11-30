import type { InsightsGoal } from '@ascend/contracts';
import * as m from 'motion/react-m';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { timing, useReducedMotion } from '@/lib/motion';
import { Button, Chip, EmptyState } from '@/ui';
import { shortDay } from '../format';
import { paceTone, percent } from '../model';
import { Section } from './Section';

/** Progress as a bar with a tick where the calendar says the goal should be by now. */
function PaceTrack({ goal }: { goal: InsightsGoal }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const label =
    goal.elapsed === null
      ? t('insights:goals.trackOpen', { progress: percent(goal.progress) })
      : t('insights:goals.track', { progress: percent(goal.progress), elapsed: percent(goal.elapsed) });
  return (
    <div role="img" aria-label={label} className="relative mt-3 h-4">
      <div className="absolute inset-x-0 top-1 h-2 overflow-hidden rounded-full bg-glass-hover">
        <m.div
          className="h-full origin-left rounded-full bg-accent"
          initial={reduced ? false : { scaleX: 0 }}
          animate={{ scaleX: goal.progress }}
          transition={{ duration: 0.6, ease: timing.ease }}
        />
      </div>
      {goal.elapsed !== null ? (
        <span
          className="absolute top-0 h-4 w-0.5 -translate-x-1/2 rounded-full bg-ink"
          style={{ left: `${percent(goal.elapsed)}%` }}
          title={t('insights:goals.expected')}
        />
      ) : null}
    </div>
  );
}

/** Each active goal against its calendar: how much is done, how much time is gone, and what that means. */
export function GoalsPaceCard({ goals, className }: { goals: readonly InsightsGoal[]; className?: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const locale = i18n.language;

  if (goals.length === 0) {
    return (
      <Section title={t('insights:goals.title')} className={className}>
        <EmptyState
          icon="mountain"
          title={t('insights:goals.empty.title')}
          className="py-4"
          action={
            <Button variant="glass" size="sm" iconRight="arrow-right" onClick={() => void navigate('/goals')}>
              {t('insights:goals.empty.action')}
            </Button>
          }
        >
          {t('insights:goals.empty.body')}
        </EmptyState>
      </Section>
    );
  }

  return (
    <Section
      title={t('insights:goals.title')}
      className={className}
      aside={
        <p className="flex items-center gap-1.5 text-xs text-faint" aria-hidden="true">
          <span className="h-3 w-0.5 rounded-full bg-ink" />
          {t('insights:goals.expected')}
        </p>
      }
    >
      <ul className="flex flex-col gap-5">
        {goals.map((goal) => {
          const facts = [
            t('insights:goals.tasks', { done: goal.tasksDone, total: goal.tasksTotal }),
            goal.daysLeft === null
              ? null
              : goal.daysLeft === 0
                ? t('insights:goals.dueToday')
                : goal.daysLeft > 0
                  ? t('insights:goals.daysLeft', { count: goal.daysLeft })
                  : t('insights:goals.daysLate', { count: -goal.daysLeft }),
            goal.projectedOn && goal.pace !== 'ahead' && goal.pace !== 'on_track'
              ? t('insights:goals.projected', { date: shortDay(goal.projectedOn, locale) })
              : null,
            goal.habitRate !== null ? t('insights:goals.habits', { percent: percent(goal.habitRate) }) : null,
          ].filter(Boolean);
          return (
            <li key={goal.id}>
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 text-sm font-medium text-ink">{goal.title}</p>
                <Chip tone={paceTone(goal.pace)} className="shrink-0">
                  {t(`insights:goals.pace.${goal.pace}`)}
                </Chip>
              </div>
              <PaceTrack goal={goal} />
              <p className="num mt-2 text-xs text-dim">{facts.join(' · ')}</p>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
