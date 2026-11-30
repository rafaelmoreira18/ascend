import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { formatClock, playedFraction } from '../format';

export interface ScrubberProps {
  position: number;
  /** 0 while the length of the episode is unknown: the bar shows no progress and cannot be dragged. */
  duration: number;
  onSeek: (seconds: number) => void;
}

/**
 * The position in the episode: a bar to drag (the jump happens on release, so dragging does not make
 * the audio stutter through every point on the way) and to move with the arrow keys.
 */
export function Scrubber({ position, duration, onSeek }: ScrubberProps) {
  const { t } = useTranslation();
  const bar = useRef<HTMLDivElement>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const known = duration > 0;
  const shown = dragged ?? position;
  const fraction = playedFraction(shown, duration);

  const at = (event: PointerEvent<HTMLDivElement>): number => {
    const box = bar.current?.getBoundingClientRect();
    if (!box || box.width === 0) return 0;
    return Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * duration;
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!known) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragged(at(event));
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragged !== null) setDragged(at(event));
  };
  const onPointerUp = () => {
    if (dragged === null) return;
    onSeek(dragged);
    setDragged(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!known) return;
    const steps: Record<string, number> = {
      ArrowLeft: position - 5,
      ArrowDown: position - 5,
      ArrowRight: position + 5,
      ArrowUp: position + 5,
      PageDown: position - 60,
      PageUp: position + 60,
      Home: 0,
      End: duration,
    };
    const target = steps[event.key];
    if (target === undefined) return;
    event.preventDefault();
    onSeek(Math.min(duration, Math.max(0, target)));
  };

  return (
    <div className="w-full">
      <div
        ref={bar}
        role="slider"
        tabIndex={0}
        aria-label={t('learn:player.scrubber')}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(shown)}
        aria-valuetext={t('learn:player.scrubberValue', {
          position: formatClock(shown),
          duration: formatClock(duration),
        })}
        aria-disabled={!known}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => setDragged(null)}
        onKeyDown={onKeyDown}
        className="relative flex h-11 cursor-pointer touch-none items-center rounded-full"
      >
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-glass-hover">
          <div className="bg-aurora h-full origin-left" style={{ transform: `scaleX(${fraction})` }} />
        </div>
        {known ? (
          <div
            className="pointer-events-none absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink shadow-[0_2px_10px_var(--shadow)] transition-transform duration-180 data-[active=true]:scale-125"
            data-active={dragged !== null}
            // The thumb stays inside the bar at both ends instead of hanging half outside.
            style={{ left: `calc(8px + ${fraction} * (100% - 16px))` }}
          />
        ) : null}
      </div>
      <div className="num -mt-1 flex justify-between text-xs text-dim">
        <span>{formatClock(shown)}</span>
        <span>{known ? `-${formatClock(Math.max(0, duration - shown))}` : '–:––'}</span>
      </div>
    </div>
  );
}
