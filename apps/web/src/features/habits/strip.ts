import type { Habit, HabitToday } from '@/api/types';

export type StripMark = 'done' | 'missed' | 'slipped' | 'pending' | 'off' | 'before';

export interface StripDay {
  day: string;
  mark: StripMark;
}

export const STRIP_DAYS = 14;

/**
 * The last 14 days of a daily habit, oldest first, as the API reports them (`Habit.recentDays`, read
 * with the rules the streak uses, so the dots and the number next to them never disagree).
 *
 * `todayLog` is the habit's state in the cached Today, which a tap changes at once: it wins over the
 * list's own answer for today, so the last dot follows a check-in without waiting for a refetch.
 * Today stays open until midnight: unanswered, it is drawn as pending, not as missed.
 */
export function dayStrip(habit: Habit, today: string, todayLog?: Pick<HabitToday, 'status'>): StripDay[] {
  // A copy of the list cached before the API sent `recentDays` may still be answered offline.
  const recent = habit.recentDays ?? [];
  return recent.slice(-STRIP_DAYS).map(({ day, status, scheduled }) => {
    const isToday = day === today;
    const current = isToday && todayLog ? todayLog.status : status;
    let mark: StripMark;
    if (day < habit.startedOn) mark = 'before';
    else if (!scheduled) mark = 'off';
    else if (current === 'done') mark = 'done';
    else if (current === 'slipped') mark = 'slipped';
    else if (isToday) mark = 'pending';
    else mark = 'missed';
    return { day, mark };
  });
}
