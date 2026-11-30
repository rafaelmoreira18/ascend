import { useCallback } from 'react';
import type { Goal, GoalDetail } from '@ascend/contracts';
import { XP, levelTitleKey } from '@ascend/domain';
import { useQueryClient } from '@tanstack/react-query';
import { writeProgress } from '@/api/progress';
import { keys } from '@/api/queries';
import { queryClient } from '@/api/queryClient';
import type { Me, Today } from '@/api/types';
import { haptic } from '@/lib/haptics';
import { outbox } from '@/offline/outbox';
import { sound } from '@/sound/engine';
import { useUi } from '@/stores/ui';
import { goalKeys } from './api';
import { progressAfterTask, toggleInDetail, toggleInList, toggleInToday } from './optimistic';

export const TASK_TOGGLE_KIND = 'task-toggle';

export interface TaskRef {
  id: string;
  goalId: string;
  done: boolean;
}

let syncing = false;

/**
 * Connects the offline queue to the goal caches, once. The shell already refetches Today and replaces
 * the guessed XP with the server's when the queue drains (`app/sync.ts`); here the goal lists are
 * refetched when everything waiting has been sent (or refused).
 */
function ensureTaskSync(): void {
  if (syncing) return;
  syncing = true;
  let touched = false;
  outbox.subscribe((event) => {
    if (event.type === 'sent' && event.action.kind === TASK_TOGGLE_KIND) touched = true;
    if (event.type === 'rejected' && event.action.kind === TASK_TOGGLE_KIND) touched = true;
    if ((event.type === 'drained' || event.type === 'rejected') && touched && outbox.size() === 0) {
      touched = false;
      void queryClient.invalidateQueries({ queryKey: goalKeys.all });
    }
  });
}

/**
 * Checks or unchecks a task the way a habit is logged: the caches change first (the goal page, the goal
 * cards, Today and the XP), the feedback fires, and the write goes to the offline queue, which sends it
 * now or when the connection is back. Returns the XP the tap gained (negative when it gave XP back).
 */
export function useToggleTask(day: string) {
  const client = useQueryClient();

  return useCallback(
    (task: TaskRef): number => {
      ensureTaskSync();
      const done = !task.done;
      const now = new Date().toISOString();

      // A refetch that started before this tap would paint the old state over it.
      void client.cancelQueries({ queryKey: goalKeys.all });
      void client.cancelQueries({ queryKey: keys.today(day) });
      client.setQueryData<GoalDetail>(goalKeys.detail(task.goalId), (goal) =>
        goal ? toggleInDetail(goal, task.id, done, day, now) : goal,
      );
      client.setQueryData<Goal[]>(goalKeys.list, (goals) =>
        goals ? toggleInList(goals, task.goalId, done) : goals,
      );
      client.setQueryData<Today>(keys.today(day), (today) =>
        today ? toggleInToday(today, task.id, done, now) : today,
      );

      const me = client.getQueryData<Me>(keys.me);
      if (me) {
        const progress = progressAfterTask(me.progress, done);
        // The task may not be in Today's list (it is checked on the goal page): the hero still moves.
        writeProgress(client, progress);
        if (progress.level > me.progress.level) {
          useUi.getState().celebrate({ level: progress.level, titleKey: levelTitleKey(progress.level) });
        } else if (done) {
          haptic('check');
          sound.play('check');
        } else {
          haptic('soft');
        }
      }

      void outbox.enqueue({
        kind: TASK_TOGGLE_KIND,
        scope: `task:${task.id}`,
        method: 'POST',
        path: done ? `/tasks/${task.id}/done` : `/tasks/${task.id}/undone`,
        body: done ? { day } : undefined,
        // Only the last answer matters: check, uncheck, check while offline is one request.
        coalesce: true,
      });
      return done ? XP.task : -XP.task;
    },
    [client, day],
  );
}
