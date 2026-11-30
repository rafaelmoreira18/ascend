import { useEffect } from 'react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { cn } from '@/lib/cn';
import { timing } from '@/lib/motion';
import { Icon, type IconName } from './icons/Icon';
import { useToasts, type ToastItem, type ToastTone } from './toast';

const icons: Record<ToastTone, IconName> = { neutral: 'info', success: 'check', danger: 'slip', xp: 'bolt' };
const tints: Record<ToastTone, string> = {
  neutral: 'text-dim',
  success: 'text-success',
  danger: 'text-danger',
  xp: 'text-xp',
};

function Toast({ item }: { item: ToastItem }) {
  const dismiss = useToasts((state) => state.dismiss);
  useEffect(() => {
    if (!item.duration) return;
    const timer = window.setTimeout(() => dismiss(item.id), item.duration);
    return () => window.clearTimeout(timer);
  }, [item.id, item.duration, dismiss]);

  return (
    <m.div
      initial={{ opacity: 0, y: 16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.98 }}
      transition={{ duration: timing.tap, ease: timing.ease }}
      className="glass-dense pointer-events-auto flex min-h-12 w-full items-center gap-3 rounded-control py-2 pl-4 pr-2 shadow-[0_12px_32px_-12px_var(--shadow)]"
    >
      <Icon name={icons[item.tone]} size={18} className={tints[item.tone]} />
      <p className="flex-1 text-sm text-ink">{item.message}</p>
      {item.action ? (
        <button
          type="button"
          className="min-h-9 rounded-[10px] px-3 text-sm font-semibold text-accent hover:bg-glass"
          onClick={() => {
            item.action?.run();
            dismiss(item.id);
          }}
        >
          {item.action.label}
        </button>
      ) : null}
    </m.div>
  );
}

/** The toast viewport: above the tab bar on a phone, bottom centre of the column on a wide screen. */
export function Toaster({ className }: { className?: string }) {
  const items = useToasts((state) => state.items);
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'pointer-events-none fixed inset-x-0 z-[70] mx-auto flex w-full max-w-[480px] flex-col gap-2 px-4',
        className,
      )}
    >
      <AnimatePresence initial={false}>
        {items.map((item) => (
          <Toast key={item.id} item={item} />
        ))}
      </AnimatePresence>
    </div>
  );
}
