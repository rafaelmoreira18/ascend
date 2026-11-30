import type { GoalHabit } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { Icon, ProgressRing } from '@/ui';

/** The habits that feed a goal: each with its streak and how often it happened in the last 30 days. */
export function LinkedHabits({ habits }: { habits: GoalHabit[] }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="goal-habits">
      <div className="mb-2 flex items-baseline justify-between px-1">
        <h3 id="goal-habits" className="eyebrow">
          {t('goals:habits.title')}
        </h3>
        <span className="text-xs text-faint">{t('goals:habits.window')}</span>
      </div>
      {habits.length === 0 ? (
        <p className="glass rounded-card px-4 py-4 text-sm text-dim">
          {t('goals:habits.empty')}{' '}
          <Link to="/habits" className="font-medium text-accent">
            {t('goals:habits.openHabits')}
          </Link>
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {habits.map((habit) => {
            const rate = habit.completionRate;
            const percent = rate === null ? null : Math.round(rate * 100);
            return (
              <li
                key={habit.id}
                className="glass flex min-h-16 items-center gap-3 rounded-card py-2 pl-3 pr-3"
              >
                <span
                  className="flex size-11 shrink-0 items-center justify-center rounded-control bg-glass-hover text-dim"
                  aria-hidden="true"
                >
                  <Icon name={habit.icon} size={22} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{habit.name}</span>
                  <span
                    className={cn(
                      'mt-0.5 flex items-center gap-1 text-xs',
                      habit.streak.current >= 7 ? 'text-xp' : 'text-dim',
                    )}
                  >
                    <Icon name="flame" size={13} />
                    <span className="num">
                      {t(habit.streak.unit === 'weeks' ? 'common:units.weeks' : 'common:units.days', {
                        count: habit.streak.current,
                      })}
                    </span>
                  </span>
                </span>
                {percent === null ? (
                  <span className="text-xs text-faint">{t('goals:habits.tooEarly')}</span>
                ) : (
                  <ProgressRing
                    value={rate ?? 0}
                    size={44}
                    stroke={3.5}
                    tone="accent"
                    label={t('goals:habits.rate', { value: percent })}
                  >
                    <span className="num text-xs font-medium text-ink">{percent}</span>
                  </ProgressRing>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
