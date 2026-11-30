import { registerSW } from 'virtual:pwa-register';
import { queryClient } from '@/api/queryClient';
import i18n from '@/i18n';
import { outbox } from '@/offline/outbox';
import { toast } from '@/ui';

/**
 * The first visit must already work offline. The worker claims the page that installed it (`clientsClaim`
 * in vite.config.ts), but everything that page read before that moment went straight to the network and
 * is in no cache. So when a worker takes control of a page that had none, the reads on screen are asked
 * again, through it this time, which is what stores them for an offline start.
 *
 * It waits for the write queue to be empty: a refetch that crosses a check-in on its way to the server
 * would paint the old day over it.
 */
function cacheFirstVisit(): void {
  const container = navigator.serviceWorker;
  // A page that already has a worker made its reads through it; a later `controllerchange` is an
  // update, which reloads the page anyway.
  if (container.controller) return;
  container.addEventListener(
    'controllerchange',
    () => {
      const refetch = async () => {
        // A first fetch that is still in flight left before the worker took over; the query client
        // would join it instead of starting another, so it is allowed to land first.
        for (let waited = 0; queryClient.isFetching() > 0 && waited < 10_000; waited += 100) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        void queryClient.refetchQueries({ type: 'active' });
      };
      if (outbox.size() === 0) {
        void refetch();
        return;
      }
      const stop = outbox.subscribe((event) => {
        if (event.type !== 'drained') return;
        stop();
        void refetch();
      });
    },
    { once: true },
  );
}

/**
 * Registers the service worker. A new version never takes over on its own: the user is told and decides
 * when to reload, so a check-in in progress is not interrupted.
 */
export function registerServiceWorker(): void {
  if ('serviceWorker' in navigator) cacheFirstVisit();
  const update = registerSW({
    onNeedRefresh() {
      toast(i18n.t('common:update.available'), {
        duration: 0,
        action: { label: i18n.t('common:update.apply'), run: () => void update(true) },
      });
    },
  });
}
