import { useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useMe } from '@/api/session';
import type { TodayTask } from '@/api/types';
import { TaskCheck } from '@/features/goals/components/TaskCheck';
import { useToggleTask } from '@/features/goals/useToggleTask';
import { cn } from '@/lib/cn';
import { useCurrentDay } from '@/lib/day';
import { formatDay } from '@/lib/format';
import { timing } from '@/lib/motion';
import { Chip, Icon } from '@/ui';

/**
 * The goal tasks due today or overdue, checked right here with the same gesture as a habit (the write
 * goes through the offline queue). A task done today stays on the list, ticked, until the day is over;
 * its text leads to the goal it belongs to.
 */
export function TaskList({ tasks }: { tasks: TodayTask[] }) {
  const { t } = useTranslation();
  const me = useMe();
  const day = useCurrentDay(me?.timezone ?? 'UTC');
  const toggle = useToggleTask(day);

  if (tasks.length === 0) {
    return (
      <p className="glass flex min-h-14 items-center gap-3 rounded-card px-4 text-sm text-dim">
        <Icon name="flag" size={18} className="text-faint" />
        {t('today:tasks.empty')}
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {tasks.map((task) => (
        <TodayTaskRow
          key={task.id}
          task={task}
          onToggle={() => toggle({ id: task.id, goalId: task.goalId, done: task.doneAt !== null })}
        />
      ))}
    </ul>
  );
}

function TodayTaskRow({ task, onToggle }: { task: TodayTask; onToggle: () => number }) {
  const { t, i18n } = useTranslation();
  const [gain, setGain] = useState<{ id: number; xp: number } | null>(null);
  const gainId = useRef(0);
  const done = task.doneAt !== null;

  const check = () => {
    const xp = onToggle();
    if (xp > 0) {
      gainId.current += 1;
      setGain({ id: gainId.current, xp });
    }
  };

  return (
    <li
      className={cn(
        'glass relative flex min-h-[72px] items-center gap-3 rounded-card py-2.5 pl-3 pr-2.5 transition-[border-color] duration-300',
        done && 'border-accent/25',
      )}
    >
      <Link to={`/goals/${task.goalId}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-control">
        <span
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-control transition-colors duration-300',
            done ? 'bg-accent/15 text-accent' : 'bg-glass-hover text-dim',
          )}
          aria-hidden="true"
        >
          <Icon name="flag" size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'line-clamp-2 font-medium leading-snug',
              done ? 'text-dim line-through decoration-faint' : 'text-ink',
            )}
          >
            {task.title}
          </span>
          <span className="mt-0.5 flex items-center gap-2 text-xs text-dim">
            <span className="truncate">{task.goalTitle}</span>
            {done ? null : task.overdue ? (
              <Chip tone="danger">
                {task.dueOn
                  ? t('today:tasks.overdueSince', {
                      day: formatDay(task.dueOn, i18n.language, { month: 'short', day: 'numeric' }),
                    })
                  : t('today:tasks.overdue')}
              </Chip>
            ) : null}
          </span>
        </span>
      </Link>
      <div className="relative shrink-0">
        <TaskCheck done={done} label={t('goals:tasks.check', { title: task.title })} onToggle={check} />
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
