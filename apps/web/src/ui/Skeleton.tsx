import { cn } from '@/lib/cn';

/** Placeholder with a slow shimmer; the shape comes from the caller's classes. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-shimmer rounded-control bg-[linear-gradient(90deg,var(--glass)_25%,var(--glass-hover)_50%,var(--glass)_75%)] bg-[length:200%_100%]',
        className,
      )}
    />
  );
}
