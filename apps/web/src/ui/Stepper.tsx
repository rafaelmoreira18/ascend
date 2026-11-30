import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './icons/Icon';

export interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Names the quantity for assistive technology ("Glasses of water"). */
  label: string;
  decrementLabel: string;
  incrementLabel: string;
  /** What sits between the buttons; defaults to the number. */
  children?: ReactNode;
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
}

/** Minus, value, plus. The value is a live region so each tap is announced. */
export function Stepper({
  value,
  onChange,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  label,
  decrementLabel,
  incrementLabel,
  children,
  size = 'md',
  disabled,
  className,
}: StepperProps) {
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  const button =
    'flex items-center justify-center rounded-full glass text-ink transition-[transform,background-color,opacity] ' +
    'duration-180 ease-out hover:bg-glass-hover active:scale-90 disabled:pointer-events-none disabled:opacity-35 ' +
    (size === 'sm' ? 'size-11' : 'size-12');

  return (
    <div role="group" aria-label={label} className={cn('inline-flex items-center gap-1.5', className)}>
      <button
        type="button"
        className={button}
        aria-label={decrementLabel}
        disabled={disabled || value <= min}
        onClick={() => onChange(clamp(value - step))}
      >
        <Icon name="minus" size={18} />
      </button>
      <output aria-live="polite" className="num min-w-12 text-center text-base font-medium text-ink">
        {children ?? value}
      </output>
      <button
        type="button"
        className={button}
        aria-label={incrementLabel}
        disabled={disabled || value >= max}
        onClick={() => onChange(clamp(value + step))}
      >
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}
