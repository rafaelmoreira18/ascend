import { useCallback } from 'react';
import type { MorningSession, MorningSessionInput } from '@ascend/contracts';
import { levelTitleKey } from '@ascend/domain';
import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { writeProgress } from '@/api/progress';
import { keys } from '@/api/queries';
import { request } from '@/api/client';
import type { Me, Today } from '@/api/types';
import { outbox } from '@/offline/outbox';
import { useUi } from '@/stores/ui';
import { applyMorningCompleted, type MorningOutcome } from './optimistic';

export const MORNING_KIND = 'morning-session';

export const morningQuery = (day: string) =>
  queryOptions({
    queryKey: ['morning-session', day] as const,
    queryFn: ({ signal }) => request<MorningSession>(`/morning-sessions/${day}`, { signal }),
    retry: false,
  });

export interface MorningWrite {
  gratitudes: string[];
  outcomes?: string[];
  durationSeconds: number;
}

/**
 * The session of the day and its two writes. Both go through the offline queue (one waiting request
 * per day: a later save replaces an earlier one that has not left yet), so the flow never waits for the
 * network and a session done on a plane is counted when the phone is back online.
 */
export function useMorningSession(day: string) {
  const client = useQueryClient();
  const session = useQuery(morningQuery(day));

  const enqueue = useCallback(
    (body: MorningSessionInput) => {
      void outbox.enqueue({
        kind: MORNING_KIND,
        scope: `${MORNING_KIND}:${day}`,
        method: 'PUT',
        path: `/morning-sessions/${day}`,
        body,
        coalesce: true,
      });
    },
    [day],
  );

  const remember = useCallback(
    (write: MorningWrite, completedAt: string | null, xpAwarded: number) => {
      client.setQueryData<MorningSession>(morningQuery(day).queryKey, (current) => ({
        day,
        gratitudes: write.gratitudes,
        outcomes: write.outcomes ?? current?.outcomes ?? [],
        durationSeconds: Math.max(write.durationSeconds, current?.durationSeconds ?? 0),
        completedAt: current?.completedAt ?? completedAt,
        xpAwarded: Math.max(current?.xpAwarded ?? 0, xpAwarded),
      }));
    },
    [client, day],
  );

  /** Saves what was written so far, without finishing. */
  const saveProgress = useCallback(
    (write: MorningWrite) => {
      remember(write, null, 0);
      enqueue({
        gratitudes: write.gratitudes,
        outcomes: write.outcomes,
        durationSeconds: write.durationSeconds,
      });
    },
    [enqueue, remember],
  );

  /** Finishes the session: Today, the XP and the level move at once; the request follows. */
  const complete = useCallback(
    (write: MorningWrite): MorningOutcome => {
      const me = client.getQueryData<Me>(keys.me);
      const fallback = me?.progress ?? {
        xp: 0,
        level: 1,
        title: '',
        levelXp: 0,
        levelSize: 500,
        fraction: 0,
      };
      // Without a cached day, a session the server already counted must not look like new XP.
      const today = client.getQueryData<Today>(keys.today(day));
      const already = !today && Boolean(session.data?.completedAt);
      const outcome = already
        ? { today: null, progress: fallback, xpDelta: 0, perfectDayGained: false, leveledUp: false }
        : applyMorningCompleted(today, fallback);

      if (outcome.today) {
        void client.cancelQueries({ queryKey: keys.today(day) });
        client.setQueryData<Today>(keys.today(day), outcome.today);
      }
      writeProgress(client, outcome.progress);
      remember(write, new Date().toISOString(), outcome.xpDelta);
      enqueue({ ...write, completed: true });

      if (outcome.leveledUp) {
        const { level } = outcome.progress;
        useUi.getState().celebrate({ level, titleKey: levelTitleKey(level) });
      }
      return outcome;
    },
    [client, day, enqueue, remember, session.data?.completedAt],
  );

  return { session, saveProgress, complete };
}
