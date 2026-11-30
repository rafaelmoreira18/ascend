import { useTranslation } from 'react-i18next';
import type { Habit, HabitToday } from '@/api/types';
import { cn } from '@/lib/cn';
import { Chip, Icon } from '@/ui';
import { KIND_ICONS } from '../kinds';
import { dayStrip } from '../strip';
import { DayStrip, WeekPips } from './DayStrip';

export interface HabitListItemProps {
  habit: Habit;
  today: string;
  /** Today's log of the habit, when the Today read model is in the cache. */
  todayLog?: HabitToday;
  onOpen: (habit: Habit) => void;
}

/** A habit in the management list: what it is, how the run is going, and the last two weeks at a glance. */
export function HabitListItem({ habit, today, todayLog, onOpen }: HabitListItemProps) {
  const { t } = useTranslation();
  const { streak, kind } = habit;
  const unitKey = streak.unit === 'weeks' ? 'common:units.weeks' : 'common:units.days';
  const target =
    kind === 'count'
      ? t('habits:status.target', { target: habit.target, unit: habit.unit ?? '' }).trim()
      : kind === 'timed'
        ? t('habits:status.target', { target: habit.target, unit: t('common:units.minutes') })
        : kind === 'weekly'
          ? t('habits:status.perWeek', { count: habit.target })
          : null;

  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(habit)}
        className="glass flex w-full items-start gap-3 rounded-card p-3 text-left transition-[transform,background-color] duration-180 ease-out hover:bg-glass-hover active:scale-[0.985]"
      >
        <span
          className="flex size-11 shrink-0 items-center justify-center rounded-control bg-glass-hover text-dim"
          aria-hidden="true"
        >
          <Icon name={habit.icon} size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            {/*
              The row is named by what it shows (name, run, kind, target, the strip, the best run), so
              it can be activated by the words on screen; only the action is added for a screen reader.
            */}
            <span className="sr-only">{t('habits:list.edit', { name: habit.name })}</span>
            <span className="truncate font-medium text-ink" aria-hidden="true">
              {habit.name}
            </span>
            <span
              className={cn(
                'num inline-flex shrink-0 items-center gap-1 text-sm',
                streak.current > 0 ? 'text-xp' : 'text-faint',
              )}
            >
              <Icon name="flame" size={14} />
              <span aria-hidden="true">{streak.current}</span>
              <span className="sr-only">
                {t('habits:list.streak', { streak: t(unitKey, { count: streak.current }) })}
              </span>
            </span>
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-1.5">
            <Chip icon={KIND_ICONS[kind]}>{t(`habits:kinds.${kind}.name`)}</Chip>
            {target ? <span className="num text-xs text-dim">{target}</span> : null}
          </span>
          <span className="mt-3 flex items-center justify-between gap-4">
            {kind === 'weekly' ? (
              <WeekPips count={todayLog?.weekCount ?? 0} target={habit.target} />
            ) : (
              <DayStrip days={dayStrip(habit, today, todayLog)} />
            )}
            <span className="num shrink-0 text-xs text-faint">
              {t('habits:list.best', { streak: t(unitKey, { count: streak.best }) })}
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}
