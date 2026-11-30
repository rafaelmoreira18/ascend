import { useCallback } from 'react';
import { XP, levelTitleKey } from '@ascend/domain';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { writeProgress } from '@/api/progress';
import { keys } from '@/api/queries';
import type { HabitLogInput, Today } from '@/api/types';
import { haptic } from '@/lib/haptics';
import { outbox } from '@/offline/outbox';
import { sound } from '@/sound/engine';
import { useUi } from '@/stores/ui';
import { toast } from '@/ui';
import { applyLog, type LogOutcome } from './optimistic';

export const HABIT_LOG_KIND = 'habit-log';

export function habitLogScope(habitId: string, day: string): string {
  return `${HABIT_LOG_KIND}:${habitId}:${day}`;
}

/**
 * Logs a habit for a day: the cache changes first (the ring, the XP and the streak move at once), the
 * feedback fires (tick, haptic, celebration) and the write goes to the offline queue, which sends it now
 * or when the connection is back.
 */
export function useLogHabit(day: string) {
  const client = useQueryClient();
  const { t } = useTranslation();

  return useCallback(
    (habitId: string, input: HabitLogInput): LogOutcome | null => {
      const today = client.getQueryData<Today>(keys.today(day));
      if (!today) return null;
      const outcome = applyLog(today, habitId, input);
      if (!outcome) return null;

      // A refetch that started before this tap would paint the old day over it.
      void client.cancelQueries({ queryKey: keys.today(day) });
      client.setQueryData<Today>(keys.today(day), outcome.today);
      writeProgress(client, outcome.today.progress);

      if (outcome.leveledUp) {
        const { level } = outcome.today.progress;
        useUi.getState().celebrate({ level, titleKey: levelTitleKey(level) });
      } else if (outcome.completed) {
        haptic('check');
        sound.play('check');
      } else if (outcome.slipped) {
        haptic('warn');
        sound.play('slip');
      } else {
        haptic('soft');
      }
      if (outcome.perfectDayGained && !outcome.leveledUp) {
        toast(t('today:perfectDayToast', { value: XP.perfectDay }), { tone: 'xp' });
      }

      void outbox.enqueue({
        kind: HABIT_LOG_KIND,
        scope: habitLogScope(habitId, day),
        method: 'PUT',
        path: `/habits/${habitId}/logs/${day}`,
        body: input,
        // A log sets the state of the day, so only the latest one matters.
        coalesce: true,
      });
      return outcome;
    },
    [client, day, t],
  );
}
