import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Card } from '@/ui';

export interface SectionProps {
  title: string;
  /** Sits opposite the title: a number, a small control. */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** One card of the screen: a quiet glass panel with its title, announced as a region. */
export function Section({ title, aside, children, className }: SectionProps) {
  const id = useId();
  return (
    <Card as="section" aria-labelledby={id} className={cn('min-w-0', className)}>
      <header className="mb-4 flex min-h-6 items-center justify-between gap-3">
        <h2 id={id} className="eyebrow">
          {title}
        </h2>
        {aside}
      </header>
      {children}
    </Card>
  );
}

/** A paragraph that stands in for a chart with nothing to draw. */
export function Quiet({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-dim">{children}</p>;
}
