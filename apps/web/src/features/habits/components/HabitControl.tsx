import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useTranslation } from 'react-i18next';
import type { HabitLogInput, TodayHabit } from '@/api/types';
import { cn } from '@/lib/cn';
import { timing } from '@/lib/motion';
import { Icon, ProgressRing } from '@/ui';
import { stepFor } from '../kinds';

export interface HabitControlProps {
  habit: TodayHabit;
  onLog: (input: HabitLogInput) => void;
}

/**
 * The daily input of a habit, by kind:
 *  - build and weekly: one check;
 *  - quit: "held" or "slipped";
 *  - count and timed: a ring that fills as you tap it, with a minus to correct.
 * Tapping an answer that is already given clears it, so every mistake is one tap away from undone.
 */
export function HabitControl({ habit, onLog }: HabitControlProps) {
  switch (habit.kind) {
    case 'build':
    case 'weekly':
      return <CheckControl habit={habit} onLog={onLog} />;
    case 'quit':
      return <QuitControl habit={habit} onLog={onLog} />;
    case 'count':
    case 'timed':
      return <MeasuredControl habit={habit} onLog={onLog} />;
  }
}

function CheckControl({ habit, onLog }: HabitControlProps) {
  const { t } = useTranslation();
  const done = habit.today.status === 'done';
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={t('habits:controls.check', { name: habit.name })}
      onClick={() => onLog({ status: done ? 'clear' : 'done' })}
      className="relative flex size-12 shrink-0 items-center justify-center rounded-full outline-offset-4"
    >
      <span
        className={cn(
          'absolute inset-0 rounded-full border transition-colors duration-180',
          done ? 'border-accent bg-accent' : 'border-line bg-glass hover:bg-glass-hover',
        )}
      />
      <AnimatePresence initial={false}>
        {done ? (
          <m.span
            key="burst"
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-2 border-accent"
            initial={{ scale: 1, opacity: 0.7 }}
            animate={{ scale: 1.9, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: timing.ease }}
          />
        ) : null}
      </AnimatePresence>
      <m.span
        className={cn('relative', done ? 'text-on-accent' : 'text-dim')}
        animate={{ scale: done ? 1 : 0.82 }}
        initial={false}
        transition={done ? timing.spring : { duration: timing.tap }}
      >
        <Icon name="check" size={22} strokeWidth={done ? 2.5 : 1.75} />
      </m.span>
    </button>
  );
}

function QuitControl({ habit, onLog }: HabitControlProps) {
  const { t } = useTranslation();
  const { status } = habit.today;
  const held = status === 'done';
  const slipped = status === 'slipped';
  return (
    <div
      role="group"
      aria-label={t('habits:controls.quitGroup', { name: habit.name })}
      className="flex shrink-0 items-center gap-1.5"
    >
      <button
        type="button"
        aria-pressed={slipped}
        aria-label={t('habits:controls.slipped', { name: habit.name })}
        title={t('habits:controls.slippedShort')}
        onClick={() => onLog({ status: slipped ? 'clear' : 'slipped' })}
        className={cn(
          'flex size-11 items-center justify-center rounded-full border transition-[transform,background-color,color,border-color] duration-180 active:scale-90',
          slipped
            ? 'border-danger/60 bg-danger/15 text-danger'
            : 'border-transparent text-faint hover:bg-glass hover:text-dim',
        )}
      >
        <Icon name="slip" size={20} />
      </button>
      <button
        type="button"
        aria-pressed={held}
        aria-label={t('habits:controls.held', { name: habit.name })}
        onClick={() => onLog({ status: held ? 'clear' : 'done' })}
        className={cn(
          'flex h-12 items-center gap-1.5 rounded-full border pl-3 pr-4 text-sm font-medium',
          'transition-[transform,background-color,color,border-color] duration-180 active:scale-95',
          held
            ? 'border-accent bg-accent text-on-accent'
            : 'border-line bg-glass text-ink hover:bg-glass-hover',
        )}
      >
        <m.span
          animate={{ scale: held ? 1 : 0.9 }}
          initial={false}
          transition={held ? timing.spring : { duration: timing.tap }}
        >
          <Icon name="shield" size={18} strokeWidth={held ? 2.25 : 1.75} />
        </m.span>
        {t('habits:controls.heldShort')}
      </button>
    </div>
  );
}

function MeasuredControl({ habit, onLog }: HabitControlProps) {
  const { t } = useTranslation();
  const { value, target, status } = habit.today;
  const step = stepFor(habit.kind, target);
  const done = status === 'done';
  const unit = habit.kind === 'timed' ? t('common:units.minutes') : (habit.unit ?? '');
  const names = { name: habit.name, step, unit, value, target };
  return (
    <div className="flex shrink-0 items-center gap-1">
      <AnimatePresence initial={false}>
        {value > 0 ? (
          <m.button
            key="minus"
            type="button"
            aria-label={t('habits:controls.decrement', names)}
            onClick={() => onLog({ value: Math.max(0, value - step) })}
            className="flex size-11 items-center justify-center rounded-full text-faint hover:bg-glass hover:text-dim active:scale-90"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ duration: timing.tap }}
          >
            <Icon name="minus" size={18} />
          </m.button>
        ) : null}
      </AnimatePresence>
      <m.button
        type="button"
        onClick={() => onLog({ value: value + step })}
        whileTap={{ scale: 0.92 }}
        transition={timing.spring}
        className="relative flex size-12 items-center justify-center rounded-full outline-offset-4"
      >
        {/* Named by its content: the action, then the ring's own label with the value on screen. */}
        <span className="sr-only">{t('habits:controls.increment', names)}</span>
        <ProgressRing
          value={target > 0 ? value / target : 0}
          size={48}
          stroke={3.5}
          tone="accent"
          label={t('habits:controls.valueOf', names)}
        >
          <span
            aria-hidden="true"
            className={cn(
              'num text-sm font-medium',
              done ? 'text-accent' : value > 0 ? 'text-ink' : 'text-faint',
            )}
          >
            {done && value === target ? (
              <Icon name="check" size={18} strokeWidth={2.5} />
            ) : value > 0 ? (
              value
            ) : (
              <Icon name="plus" size={18} />
            )}
          </span>
        </ProgressRing>
      </m.button>
    </div>
  );
}
