import { XP, progressFor } from '@ascend/domain';
import type { Progress, Today } from '@/api/types';
import { applyLog } from '@/features/habits/optimistic';

export interface MorningOutcome {
  /** The day as it will look once the server has finished the session; null when Today is not cached. */
  today: Today | null;
  progress: Progress;
  /** XP gained by finishing: the session itself, plus the perfect-day bonus when it completes the day. */
  xpDelta: number;
  perfectDayGained: boolean;
  leveledUp: boolean;
}

/**
 * Finishing the morning session, applied to the cached day exactly as the API will: the session is
 * marked done, its XP is added once, and the `morning` habit is checked through the same rule a tap on
 * the habit uses (which is what may complete a perfect day). A session that was already finished
 * changes nothing.
 */
export function applyMorningCompleted(today: Today | undefined, fallback: Progress): MorningOutcome {
  if (!today) {
    const progress = progressFor(fallback.xp + XP.morning);
    return {
      today: null,
      progress,
      xpDelta: XP.morning,
      perfectDayGained: false,
      leveledUp: progress.level > fallback.level,
    };
  }
  if (today.morning.completed) {
    return { today, progress: today.progress, xpDelta: 0, perfectDayGained: false, leveledUp: false };
  }

  let next = today;
  let xpDelta: number = XP.morning;
  let perfectDayGained = false;
  const habit = today.habits.find((item) => item.systemKey === 'morning' && item.archivedAt === null);
  if (habit && habit.today.status !== 'done') {
    const logged = applyLog(today, habit.id, { status: 'done' });
    if (logged) {
      next = logged.today;
      xpDelta += logged.xpDelta;
      perfectDayGained = logged.perfectDayGained;
    }
  }
  const progress = progressFor(today.progress.xp + xpDelta);
  return {
    today: { ...next, progress, morning: { ...today.morning, completed: true } },
    progress,
    xpDelta,
    perfectDayGained,
    leveledUp: progress.level > today.progress.level,
  };
}
