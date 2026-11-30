import { useEffect, useId, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, animate, useMotionValue } from 'motion/react';
import * as m from 'motion/react-m';
import { cn } from '@/lib/cn';
import { timing, useReducedMotion } from '@/lib/motion';
import { IconButton } from './Button';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** Label of the close button (comes from the dictionary of the caller). */
  closeLabel: string;
  children: ReactNode;
  /** Sticks to the bottom of the sheet, above the safe area: where the primary action lives. */
  footer?: ReactNode;
  /** Runs before the title: a back button in multi-step sheets. */
  leading?: ReactNode;
  className?: string;
}

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Distance (px) or speed (px/ms) of a downward drag that closes the sheet. */
const CLOSE_DISTANCE = 110;
const CLOSE_VELOCITY = 0.55;

let openSheets = 0;

function lockScroll(): () => void {
  openSheets += 1;
  document.documentElement.style.overflow = 'hidden';
  return () => {
    openSheets -= 1;
    if (openSheets === 0) document.documentElement.style.overflow = '';
  };
}

/**
 * Bottom sheet: slides up in 320 ms, closes by dragging its header down, tapping the scrim or pressing
 * Escape. Focus moves into it and returns to the opener; Tab stays inside while it is open.
 */
export function Sheet(props: SheetProps) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>{props.open ? <SheetPanel key="sheet" {...props} /> : null}</AnimatePresence>,
    document.body,
  );
}

function SheetPanel({
  onClose,
  title,
  description,
  closeLabel,
  children,
  footer,
  leading,
  className,
}: SheetProps) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const dragY = useMotionValue(0);
  const drag = useRef<{ startY: number; lastY: number; lastT: number; velocity: number } | null>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const unlock = lockScroll();
    const node = panel.current;
    // Fields first: a sheet that asks for something should be ready to type into.
    const target = node?.querySelector<HTMLElement>('[data-autofocus]') ?? node;
    target?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close.current();
        return;
      }
      if (event.key !== 'Tab' || !node) return;
      const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (item) => item.offsetParent !== null,
      );
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === node)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      unlock();
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button,a,input,textarea')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startY: event.clientY, lastY: event.clientY, lastT: event.timeStamp, velocity: 0 };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    const dt = Math.max(1, event.timeStamp - state.lastT);
    state.velocity = (event.clientY - state.lastY) / dt;
    state.lastY = event.clientY;
    state.lastT = event.timeStamp;
    // Dragging up meets resistance instead of lifting the sheet off the bottom edge.
    const offset = event.clientY - state.startY;
    dragY.set(offset > 0 ? offset : offset / 6);
  };
  const onPointerEnd = () => {
    const state = drag.current;
    if (!state) return;
    drag.current = null;
    if (dragY.get() > CLOSE_DISTANCE || state.velocity > CLOSE_VELOCITY) {
      close.current();
      return;
    }
    animate(dragY, 0, reduced ? { duration: 0 } : timing.spring);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <m.div
        className="absolute inset-0 bg-scrim"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: timing.tap }}
        onClick={onClose}
        aria-hidden="true"
      />
      <m.div
        className="relative w-full max-w-[520px]"
        initial={reduced ? { opacity: 0 } : { y: '100%' }}
        animate={reduced ? { opacity: 1 } : { y: 0 }}
        exit={reduced ? { opacity: 0 } : { y: '100%' }}
        transition={{ duration: timing.slide, ease: timing.ease }}
      >
        <m.div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          style={{ y: dragY }}
          className={cn(
            'glass-dense flex max-h-[92dvh] flex-col rounded-t-[28px] border-b-0 outline-none',
            'shadow-[0_-24px_60px_-20px_var(--shadow)] rail:mb-6 rail:rounded-[28px] rail:border-b',
            className,
          )}
        >
          <div
            className="shrink-0 cursor-grab touch-none px-4 pb-2 pt-2.5 active:cursor-grabbing"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
          >
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-line" aria-hidden="true" />
            <div className="flex min-h-11 items-center gap-2">
              {leading}
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="truncate font-display text-lg font-medium text-ink">
                  {title}
                </h2>
                {description ? <p className="truncate text-sm text-dim">{description}</p> : null}
              </div>
              <IconButton icon="close" label={closeLabel} variant="ghost" onClick={onClose} />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
          {footer ? (
            <div className="shrink-0 border-t border-hairline px-4 pt-3 pb-[calc(var(--safe-bottom)+12px)]">
              {footer}
            </div>
          ) : (
            <div className="pb-safe shrink-0" />
          )}
        </m.div>
      </m.div>
    </div>
  );
}
