import { writeProgress } from '@/api/progress';
import { keys } from '@/api/queries';
import { queryClient } from '@/api/queryClient';
import type { Progress } from '@/api/types';
import i18n from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { useConnectivity } from '@/offline/connectivity';
import { outbox, startOutbox } from '@/offline/outbox';
import { toast } from '@/ui';

/**
 * Connects the offline queue to the caches. While writes are waiting, the screen shows the optimistic
 * state; once the queue drains, the server's version replaces it:
 *  - the XP total comes from the last answer and is written wherever it shows (`writeProgress`);
 *  - Today, the habit list and Insights are refetched, once, however many writes were replayed;
 *  - a write the server refused for good is reported and the caches are corrected the same way.
 */
export function startSync(): void {
  let lastProgress: Progress | null = null;
  let wasOffline = false;

  useConnectivity.subscribe((state) => {
    if (!state.online) wasOffline = true;
  });

  const reconcile = () => {
    void queryClient.invalidateQueries({ queryKey: keys.todayAll });
    void queryClient.invalidateQueries({ queryKey: keys.habitsAll });
    void queryClient.invalidateQueries({ queryKey: keys.insightsAll });
  };

  outbox.subscribe((event) => {
    switch (event.type) {
      case 'sent': {
        // Every queued write (a habit log, a task, the morning session) answers with the new `progress`.
        const progress = (event.response as { progress?: Progress } | undefined)?.progress;
        if (progress) lastProgress = progress;
        break;
      }
      case 'rejected':
        toast(errorMessage(i18n.t.bind(i18n), event.error), { tone: 'danger' });
        if (outbox.size() === 0) {
          void queryClient.invalidateQueries({ queryKey: keys.me });
          reconcile();
        }
        break;
      case 'drained':
        if (lastProgress) {
          writeProgress(queryClient, lastProgress);
          lastProgress = null;
        }
        reconcile();
        if (wasOffline) {
          wasOffline = false;
          toast(i18n.t('common:offline.synced'), { tone: 'success' });
        }
        break;
      default:
        break;
    }
  });

  startOutbox();
}
