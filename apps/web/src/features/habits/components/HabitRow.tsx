import { useRef, useState, type CSSProperties } from 'react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useTranslation } from 'react-i18next';
import type { HabitLogInput, TodayHabit } from '@/api/types';
import { cn } from '@/lib/cn';
import { timing } from '@/lib/motion';
import { Icon } from '@/ui';
import type { LogOutcome } from '../optimistic';
import { HabitControl } from './HabitControl';

export interface HabitRowProps {
  habit: TodayHabit;
  /** Returns what the log did, so the row can show the XP it earned. */
  onLog: (habitId: string, input: HabitLogInput) => LogOutcome | null;
  /** Rows of days that are not scheduled are quieter. */
  muted?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** One habit of the day: icon, name, the line that says where it stands, and the control of its kind. */
export function HabitRow({ habit, onLog, muted, className, style }: HabitRowProps) {
  const { t } = useTranslation();
  const [gain, setGain] = useState<{ id: number; xp: number } | null>(null);
  const gainId = useRef(0);
  const { status } = habit.today;
  const done = status === 'done';
  const slipped = status === 'slipped';

  const log = (input: HabitLogInput) => {
    const outcome = onLog(habit.id, input);
    if (outcome && outcome.xpDelta > 0) {
      gainId.current += 1;
      setGain({ id: gainId.current, xp: outcome.xpDelta });
    }
  };

  return (
    <li
      className={cn(
        'glass relative flex min-h-[72px] items-center gap-3 rounded-card py-2.5 pl-3 pr-2.5 transition-[border-color,opacity] duration-300',
        done && 'border-accent/25',
        slipped && 'border-danger/25',
        muted && !done && 'opacity-70',
        className,
      )}
      style={style}
    >
      <span
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-control transition-colors duration-300',
          done
            ? 'bg-accent/15 text-accent'
            : slipped
              ? 'bg-danger/10 text-danger'
              : 'bg-glass-hover text-dim',
        )}
        aria-hidden="true"
      >
        <Icon name={habit.icon} size={22} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-ink">{habit.name}</p>
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-xs text-dim">
          <StatusLine habit={habit} />
        </p>
      </div>
      <div className="relative">
        <HabitControl habit={habit} onLog={log} />
        <AnimatePresence>
          {gain ? (
            <m.span
              key={gain.id}
              aria-hidden="true"
              className="num pointer-events-none absolute -top-1 right-1 whitespace-nowrap text-sm font-semibold text-xp"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: [0, 1, 1, 0], y: -26 }}
              transition={{ duration: 1.1, ease: timing.ease, times: [0, 0.15, 0.7, 1] }}
              onAnimationComplete={() => setGain((current) => (current?.id === gain.id ? null : current))}
            >
              {t('common:progress.xpGain', { value: gain.xp })}
            </m.span>
          ) : null}
        </AnimatePresence>
      </div>
    </li>
  );
}

/**
 * The dim line under the name: progress for measured and weekly habits, the streak for the others.
 * The line is a flex row that cannot wrap: the numbers keep their width and the sentence at the end
 * (the detail, or what completes a system habit) is the part that gives way, with an ellipsis.
 */
function StatusLine({ habit }: { habit: TodayHabit }) {
  const { t } = useTranslation();
  const { kind, streak, today } = habit;
  const unit = kind === 'timed' ? t('common:units.minutes') : (habit.unit ?? '');
  const streakText =
    streak.current > 0
      ? t(streak.unit === 'weeks' ? 'common:units.weeks' : 'common:units.days', { count: streak.current })
      : null;

  return (
    <>
      {kind === 'count' || kind === 'timed' ? (
        <span className="num shrink-0 text-ink/80">
          {t('habits:status.measured', { value: today.value, target: today.target, unit }).trim()}
        </span>
      ) : null}
      {kind === 'weekly' ? (
        <span className="num shrink-0 text-ink/80">
          {t('habits:status.week', { count: today.weekCount ?? 0, target: today.target })}
        </span>
      ) : null}
      {kind === 'quit' && today.status === 'slipped' ? (
        <span className="shrink-0 text-danger">{t('habits:status.slipped')}</span>
      ) : null}
      {streakText ? (
        <span className={cn('inline-flex shrink-0 items-center gap-1', streak.current >= 7 && 'text-xp')}>
          <Icon name="flame" size={13} />
          <span className="num">{streakText}</span>
        </span>
      ) : null}
      {habit.systemKey ? (
        <span className="min-w-0 truncate text-faint">{t(`habits:status.auto.${habit.systemKey}`)}</span>
      ) : null}
      {!streakText &&
      kind !== 'count' &&
      kind !== 'timed' &&
      kind !== 'weekly' &&
      today.status !== 'slipped' &&
      !habit.systemKey ? (
        <span className="min-w-0 truncate text-faint">{habit.detail || t(`habits:kinds.${kind}.hint`)}</span>
      ) : null}
    </>
  );
}
