import { useRef, useState } from 'react';
import type { Task } from '@ascend/contracts';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { formatDay } from '@/lib/format';
import { timing } from '@/lib/motion';
import { Icon, IconButton } from '@/ui';
import { dueLabel, type DueTone } from '../tasks';
import { TaskCheck } from './TaskCheck';

const tones: Record<DueTone, string> = {
  neutral: 'text-dim',
  accent: 'text-accent',
  danger: 'text-danger',
  success: 'text-faint',
};

export interface TaskRowProps {
  task: Task;
  today: string;
  /** Returns the XP the tap gained, so the row can show it rising. */
  onToggle: (task: Task) => number;
  onEdit: (task: Task) => void;
  /** While arranging, the check gives way to the arrows that move the task. */
  arranging?: boolean;
  onMove?: (task: Task, by: -1 | 1) => void;
  first?: boolean;
  last?: boolean;
}

/** One task of a goal: the title and its date on the left (tap to edit), the check on the right. */
export function TaskRow({ task, today, onToggle, onEdit, arranging, onMove, first, last }: TaskRowProps) {
  const { t, i18n } = useTranslation();
  const [gain, setGain] = useState<{ id: number; xp: number } | null>(null);
  const gainId = useRef(0);
  const done = Boolean(task.doneAt);
  const due = dueLabel(task, today);

  const toggle = () => {
    const xp = onToggle(task);
    if (xp > 0) {
      gainId.current += 1;
      setGain({ id: gainId.current, xp });
    }
  };

  return (
    <li
      className={cn(
        'glass relative flex min-h-16 items-center gap-2 rounded-card py-2 pl-1 pr-2.5 transition-[border-color] duration-300',
        done && 'border-accent/25',
      )}
    >
      <button
        type="button"
        onClick={() => onEdit(task)}
        className="flex min-h-12 min-w-0 flex-1 flex-col justify-center rounded-control px-3 text-left"
      >
        {/* Named by its content (the action for a screen reader, then the due line on screen). */}
        <span className="sr-only">{t('goals:tasks.edit', { title: task.title })}</span>
        <span
          aria-hidden="true"
          className={cn(
            'line-clamp-2 font-medium leading-snug transition-colors duration-300',
            done ? 'text-dim line-through decoration-faint' : 'text-ink',
          )}
        >
          {task.title}
        </span>
        {due ? (
          <span className={cn('mt-0.5 flex items-center gap-1 text-xs', tones[due.tone])}>
            <Icon name={due.key === 'done' ? 'check' : 'calendar'} size={12} />
            {t(`goals:tasks.due.${due.key}`, {
              day: due.day ? formatDay(due.day, i18n.language, { month: 'short', day: 'numeric' }) : '',
            })}
          </span>
        ) : null}
      </button>

      {arranging && onMove ? (
        <div className="flex shrink-0 items-center">
          <IconButton
            icon="arrow-up"
            variant="ghost"
            label={t('goals:tasks.moveUp', { title: task.title })}
            disabled={first}
            onClick={() => onMove(task, -1)}
          />
          <IconButton
            icon="arrow-up"
            variant="ghost"
            className="rotate-180"
            label={t('goals:tasks.moveDown', { title: task.title })}
            disabled={last}
            onClick={() => onMove(task, 1)}
          />
        </div>
      ) : (
        <div className="relative shrink-0">
          <TaskCheck done={done} label={t('goals:tasks.check', { title: task.title })} onToggle={toggle} />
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
      )}
    </li>
  );
}
