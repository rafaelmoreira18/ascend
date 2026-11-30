import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './icons/Icon';

export interface EmptyStateProps {
  icon: IconName;
  /** Replaces the icon medallion with a larger illustration (a chart preview, for instance). */
  art?: ReactNode;
  /** A small label above the title ("In the next release"). */
  eyebrow?: string;
  title: string;
  /** What goes here, in one or two sentences. */
  children: ReactNode;
  /** The first action (a `Button`). */
  action?: ReactNode;
  className?: string;
}

/** An honest empty state: says what belongs here and offers the way to start. */
export function EmptyState({ icon, art, eyebrow, title, children, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-10 text-center', className)}>
      {art ? (
        // An illustration: nothing in it is announced, so nothing in it may take focus either.
        <div className="mb-6" aria-hidden="true" inert>
          {art}
        </div>
      ) : (
        <div className="relative mb-6 flex size-28 items-center justify-center">
          <svg viewBox="0 0 112 112" className="absolute inset-0 size-full" aria-hidden="true" fill="none">
            <circle cx="56" cy="56" r="55" className="stroke-hairline" />
            <circle
              cx="56"
              cy="56"
              r="42"
              className="stroke-line"
              strokeDasharray="2 7"
              strokeLinecap="round"
            />
            <path
              d="M56 1a55 55 0 0 1 47.600 27.500"
              className="stroke-accent"
              strokeWidth="1.500"
              strokeLinecap="round"
            />
            <circle cx="103.600" cy="28.500" r="2.500" className="fill-ink" />
          </svg>
          <div className="glass flex size-16 items-center justify-center rounded-full text-accent">
            <Icon name={icon} size={28} strokeWidth={1.5} />
          </div>
        </div>
      )}
      {eyebrow ? <p className="eyebrow mb-2 text-accent">{eyebrow}</p> : null}
      <h2 className="font-display text-lg font-medium text-ink">{title}</h2>
      <p className="mt-2 max-w-[34ch] text-sm text-dim">{children}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
