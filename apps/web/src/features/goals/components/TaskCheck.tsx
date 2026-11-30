import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { cn } from '@/lib/cn';
import { timing } from '@/lib/motion';
import { Icon } from '@/ui';

/**
 * The check of a task. It moves exactly like the check of a habit (the ring that bursts, the tick that
 * springs), because finishing a task and keeping a habit are the same gesture.
 */
export function TaskCheck({ done, label, onToggle }: { done: boolean; label: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      onClick={onToggle}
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
