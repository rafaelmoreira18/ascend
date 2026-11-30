import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './icons/Icon';

type Tone = 'neutral' | 'accent' | 'xp' | 'danger' | 'success';

const tones: Record<Tone, string> = {
  neutral: 'border-line bg-glass text-dim',
  accent: 'border-accent/30 bg-accent/10 text-accent',
  xp: 'border-xp/30 bg-xp/10 text-xp',
  danger: 'border-danger/30 bg-danger/10 text-danger',
  success: 'border-success/30 bg-success/10 text-success',
};

export interface ChipProps {
  children: ReactNode;
  icon?: IconName;
  tone?: Tone;
  /** With `onClick` the chip is a toggle button and `selected` is announced as pressed. */
  selected?: boolean;
  onClick?: () => void;
  className?: string;
}

export function Chip({ children, icon, tone = 'neutral', selected, onClick, className }: ChipProps) {
  const base = cn(
    'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium',
    onClick ? 'min-h-9 transition-colors duration-180 active:scale-[0.97]' : 'min-h-6',
    selected ? 'border-accent/50 bg-accent/15 text-ink' : tones[tone],
    className,
  );
  if (onClick) {
    return (
      <button type="button" className={base} aria-pressed={selected ?? false} onClick={onClick}>
        {icon ? <Icon name={icon} size={14} /> : null}
        {children}
      </button>
    );
  }
  return (
    <span className={base}>
      {icon ? <Icon name={icon} size={14} /> : null}
      {children}
    </span>
  );
}
