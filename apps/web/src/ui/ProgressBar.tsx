import { cn } from '@/lib/cn';

type Tone = 'accent' | 'xp' | 'aurora' | 'success';

const fills: Record<Tone, string> = {
  accent: 'bg-accent',
  xp: 'bg-xp',
  aurora: 'bg-aurora',
  success: 'bg-success',
};

export interface ProgressBarProps {
  /** 0..1 */
  value: number;
  /** Text alternative, e.g. "740 of 1,500 XP". */
  label: string;
  tone?: Tone;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export function ProgressBar({ value, label, tone = 'accent', size = 'sm', className }: ProgressBarProps) {
  const fraction = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(fraction * 100)}
      aria-valuetext={label}
      className={cn(
        'w-full overflow-hidden rounded-full bg-glass-hover',
        size === 'xs' ? 'h-0.5' : size === 'sm' ? 'h-1.5' : 'h-2.5',
        className,
      )}
    >
      <div
        className={cn(
          'h-full origin-left rounded-full transition-transform duration-[320ms] ease-out',
          fills[tone],
        )}
        style={{ transform: `scaleX(${fraction})` }}
      />
    </div>
  );
}
