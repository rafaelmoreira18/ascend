import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { WHEEL_MAX_SCORE } from '@ascend/domain';
import { haptic } from '@/lib/haptics';
import { IconButton } from '@/ui';
import { angleOfValue, dialArc, dialPoint, valueAtPoint } from './dial';

export interface ScoreDialProps {
  value: number;
  onChange: (value: number) => void;
  /** A CSS colour (a token reference) for the arc and the knob: the hue of the area being rated. */
  color: string;
  /** Names the control ("Health, from 0 to 10"). */
  label: string;
  /** Read with the value ("7, going well"). */
  valueText: string;
  decreaseLabel: string;
  increaseLabel: string;
  /** Mark of the previous assessment on the arc. */
  previous?: number | null;
  /** What sits in the middle of the dial: the number and its word. */
  children: ReactNode;
}

const SIZE = 264;
const CENTER = SIZE / 2;
const RADIUS = 108;
const STROKE = 12;

/**
 * The dial an area is rated with: drag anywhere around the arc, tap a point on it, or use the buttons
 * and the arrow keys. Every step ticks under the thumb.
 */
export function ScoreDial({
  value,
  onChange,
  color,
  label,
  valueText,
  decreaseLabel,
  increaseLabel,
  previous,
  children,
}: ScoreDialProps) {
  const dragging = useRef(false);
  const max = WHEEL_MAX_SCORE;
  const arc = dialArc(CENTER, RADIUS);
  const knob = dialPoint(CENTER, RADIUS, angleOfValue(value, max));
  const ghost =
    previous === null || previous === undefined
      ? null
      : dialPoint(CENTER, RADIUS, angleOfValue(previous, max));

  const set = (next: number) => {
    const clamped = Math.min(max, Math.max(0, next));
    if (clamped === value) return;
    haptic('soft');
    onChange(clamped);
  };

  const fromPointer = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const scale = SIZE / box.width;
    const dx = (event.clientX - box.left) * scale - CENTER;
    const dy = (event.clientY - box.top) * scale - CENTER;
    // The middle of the dial is for reading the number, not for setting it.
    if (Math.hypot(dx, dy) < RADIUS * 0.45) return;
    set(valueAtPoint(dx, dy, max));
  };

  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    const steps: Record<string, number> = {
      ArrowRight: value + 1,
      ArrowUp: value + 1,
      ArrowLeft: value - 1,
      ArrowDown: value - 1,
      Home: 0,
      End: max,
    };
    const next = steps[event.key];
    if (next === undefined) return;
    event.preventDefault();
    set(next);
  };

  return (
    <div className="relative mx-auto w-full max-w-[264px]">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={valueText}
        className="block w-full cursor-pointer touch-none select-none overflow-visible rounded-full outline-offset-8"
        style={{ color }}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          dragging.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          fromPointer(event);
        }}
        onPointerMove={(event) => {
          if (dragging.current) fromPointer(event);
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
      >
        <path
          d={arc.path}
          fill="none"
          className="stroke-glass-hover"
          strokeWidth={STROKE}
          strokeLinecap="round"
        />
        {/* The halo: the same arc, wide and faint, so the progress glows in the hue of the area. */}
        <path
          d={arc.path}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.16"
          strokeWidth={STROKE + 14}
          strokeLinecap="round"
          strokeDasharray={`${(value / max) * arc.length} ${arc.length}`}
          className="transition-[stroke-dasharray] duration-180 ease-out"
        />
        <path
          d={arc.path}
          fill="none"
          stroke="currentColor"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={`${value === 0 ? 0.01 : (value / max) * arc.length} ${arc.length}`}
          className="transition-[stroke-dasharray] duration-180 ease-out"
        />
        {Array.from({ length: max + 1 }, (_, step) => {
          const at = dialPoint(CENTER, RADIUS + 20, angleOfValue(step, max));
          return (
            <circle
              key={step}
              cx={at.x}
              cy={at.y}
              r={step === value ? 2.6 : 1.6}
              fill={step <= value ? 'currentColor' : undefined}
              className={step <= value ? undefined : 'fill-faint'}
            />
          );
        })}
        {ghost ? (
          <circle cx={ghost.x} cy={ghost.y} r="4" className="fill-bg stroke-dim" strokeWidth="1.5" />
        ) : null}
        <g
          className="transition-transform duration-180 ease-out"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        >
          <circle r="15" className="fill-bg" stroke="currentColor" strokeWidth="3" />
          <circle r="5" fill="currentColor" />
        </g>
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        {children}
      </div>
      <div className="absolute inset-x-0 -bottom-1 flex items-center justify-center gap-16">
        <IconButton icon="minus" label={decreaseLabel} disabled={value <= 0} onClick={() => set(value - 1)} />
        <IconButton
          icon="plus"
          label={increaseLabel}
          disabled={value >= max}
          onClick={() => set(value + 1)}
        />
      </div>
    </div>
  );
}
