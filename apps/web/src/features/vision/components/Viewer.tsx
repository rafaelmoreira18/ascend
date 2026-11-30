import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { VisionItem } from '@ascend/contracts';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { timing } from '@/lib/motion';
import { Icon, IconButton } from '@/ui';

interface Props {
  items: readonly VisionItem[];
  /** Index of the image on screen, or null when the viewer is closed. */
  index: number | null;
  onIndex: (index: number) => void;
  onClose: () => void;
  onEdit?: (item: VisionItem) => void;
  /** Something is open above the viewer (the edit sheet): keys belong to it. */
  locked?: boolean;
}

const SWIPE_DISTANCE = 48;

/**
 * One image at a time, as large as the screen allows, over black: swipe or use the arrows to move, tap
 * the close button or press Escape to leave. Always dark, whatever the theme: it is a place to look at
 * a picture, and the caption must read over any photo.
 */
export function Viewer(props: Props) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {props.index !== null ? <ViewerPanel key="viewer" {...props} /> : null}
    </AnimatePresence>,
    document.body,
  );
}

function ViewerPanel({ items, index, onIndex, onClose, onEdit, locked = false }: Props) {
  const { t } = useTranslation();
  const panel = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const position = Math.min(items.length - 1, Math.max(0, index ?? 0));
  const item = items[position];
  const step = (delta: number) => {
    const next = position + delta;
    if (next >= 0 && next < items.length) onIndex(next);
  };
  const latest = useRef({ step, onClose, locked });
  useEffect(() => {
    latest.current = { step, onClose, locked };
  });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    document.documentElement.style.overflow = 'hidden';
    panel.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (latest.current.locked) return;
      if (event.key === 'Escape') latest.current.onClose();
      if (event.key === 'ArrowLeft') latest.current.step(-1);
      if (event.key === 'ArrowRight') latest.current.step(1);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.documentElement.style.overflow = '';
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  // The board changed under the viewer (the last image was removed): nothing left to show.
  useEffect(() => {
    if (!item) latest.current.onClose();
  }, [item]);
  if (!item) return null;

  const onPointerDown = (event: ReactPointerEvent) => {
    if ((event.target as HTMLElement).closest('button,a')) return;
    swipe.current = { x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: ReactPointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
    else if (dy > SWIPE_DISTANCE * 2 && Math.abs(dy) > Math.abs(dx)) onClose();
  };

  return (
    <m.div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={t('vision:viewer.label')}
      tabIndex={-1}
      className="fixed inset-0 z-40 flex touch-none flex-col bg-bg text-ink outline-none [color-scheme:dark]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: timing.tap }}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (swipe.current = null)}
    >
      <header className="relative z-10 flex h-14 shrink-0 items-center justify-between px-3 pt-safe">
        <IconButton icon="close" label={t('common:actions.close')} variant="ghost" onClick={onClose} />
        <p className="num text-sm text-dim" aria-live="polite">
          {t('vision:viewer.position', { position: position + 1, total: items.length })}
        </p>
        {onEdit ? (
          <IconButton
            icon="pen"
            label={t('vision:viewer.edit')}
            variant="ghost"
            onClick={() => onEdit(item)}
          />
        ) : (
          <span className="size-11" />
        )}
      </header>

      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        <m.img
          key={item.id}
          src={item.image.url}
          alt={item.caption || t('vision:imageAlt')}
          width={item.image.width}
          height={item.image.height}
          draggable={false}
          className="max-h-full max-w-full select-none object-contain"
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: timing.slide, ease: timing.ease }}
        />
        {position > 0 ? (
          <div className="absolute left-3 top-1/2 hidden -translate-y-1/2 sm:block">
            <IconButton
              icon="chevron-left"
              label={t('vision:viewer.previous')}
              className="glass-dense"
              onClick={() => step(-1)}
            />
          </div>
        ) : null}
        {position < items.length - 1 ? (
          <div className="absolute right-3 top-1/2 hidden -translate-y-1/2 sm:block">
            <IconButton
              icon="chevron-right"
              label={t('vision:viewer.next')}
              className="glass-dense"
              onClick={() => step(1)}
            />
          </div>
        ) : null}
      </div>

      <footer className="mx-auto flex min-h-24 w-full max-w-[520px] shrink-0 flex-col items-center justify-center gap-3 px-6 pb-[calc(var(--safe-bottom)+20px)] pt-4 text-center">
        {item.caption ? (
          <p className="font-display text-lg font-medium leading-snug text-ink">{item.caption}</p>
        ) : null}
        {item.goalId ? (
          <Link
            to={`/goals/${item.goalId}`}
            onClick={onClose}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-glass px-3 text-xs font-medium text-dim hover:text-ink"
          >
            <Icon name="flag" size={14} />
            {t('vision:viewer.goal')}
          </Link>
        ) : null}
        {items.length > 1 ? (
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {items.map((entry, dot) => (
              <span
                key={entry.id}
                className={
                  dot === position ? 'h-1.5 w-4 rounded-full bg-ink' : 'size-1.5 rounded-full bg-glass-hover'
                }
              />
            ))}
          </div>
        ) : null}
      </footer>
    </m.div>
  );
}
