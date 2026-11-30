import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import type { StripDay, StripMark } from '../strip';

/** Shape and tone per mark: the shapes differ, so the strip reads without colour. */
const marks: Record<StripMark, string> = {
  done: 'size-2.5 rounded-full bg-accent',
  missed: 'size-2.5 rounded-full border border-faint',
  slipped: 'size-2.5 rotate-45 rounded-[2px] border border-danger',
  pending: 'size-2.5 rounded-full border-[1.5px] border-accent',
  off: 'size-1 rounded-full bg-faint/60',
  before: 'size-1 rounded-full bg-transparent',
};

/** The last 14 days as a row of dots, oldest on the left, today on the right. */
export function DayStrip({ days, className }: { days: StripDay[]; className?: string }) {
  const { t } = useTranslation();
  const done = days.filter((day) => day.mark === 'done').length;
  const known = days.filter(
    (day) => day.mark === 'done' || day.mark === 'missed' || day.mark === 'slipped',
  ).length;
  return (
    <div
      role="img"
      aria-label={t('habits:strip.summary', { done, known })}
      className={cn('flex h-3 w-full max-w-[205px] items-center justify-between', className)}
    >
      {days.map((day) => (
        <span key={day.day} className="flex w-2.5 items-center justify-center">
          <span className={marks[day.mark]} />
        </span>
      ))}
    </div>
  );
}

/** Weekly habits are judged by the week: one pip per check the week asks for. */
export function WeekPips({
  count,
  target,
  className,
}: {
  count: number;
  target: number;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="img"
      aria-label={t('habits:status.week', { count, target })}
      className={cn('flex h-3 items-center gap-[5px]', className)}
    >
      {Array.from({ length: Math.min(target, 7) }, (_, index) => (
        <span
          key={index}
          className={cn('h-2.5 w-5 rounded-full', index < count ? 'bg-accent' : 'border border-faint')}
        />
      ))}
    </div>
  );
}
