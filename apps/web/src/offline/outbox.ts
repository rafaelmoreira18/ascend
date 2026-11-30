import { isApiError, request } from '@/api/client';
import { useConnectivity } from './connectivity';
import { idbStore } from './idb';
import { createQueue, memoryStore, type QueueStore } from './queue';

function durableStore(): QueueStore {
  try {
    if (typeof indexedDB !== 'undefined') return idbStore(indexedDB);
  } catch {
    /* Some private modes throw on access. */
  }
  // Without IndexedDB the queue still orders and retries writes; it just does not survive a reload.
  return memoryStore();
}

/** The app's queue: IndexedDB for storage, the API client for transport. */
export const outbox = createQueue({
  store: durableStore(),
  send: (action) =>
    request(action.path, { method: action.method, body: action.body, idempotencyKey: action.key }),
  isTransient: (error) => (isApiError(error) ? error.transient : true),
});

let started = false;

/** Wires the queue to the browser: replay on reconnect and on return to the app, and feed the indicator. */
export function startOutbox(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const connectivity = useConnectivity.getState();

  outbox.subscribe((event) => {
    if (event.type === 'change') connectivity.set({ pending: event.size });
    if (event.type === 'sent') connectivity.set({ online: true });
    if (event.type === 'stalled') {
      // The device may claim to be online while the request cannot reach the API (captive portal, tunnel).
      const network = event.error === null || (isApiError(event.error) && event.error.network);
      if (network) connectivity.set({ online: false });
    }
  });

  window.addEventListener('online', () => {
    connectivity.set({ online: true });
    void outbox.flush();
  });
  window.addEventListener('offline', () => connectivity.set({ online: false }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void outbox.flush();
  });
  void outbox.ready.then(() => outbox.flush());
}
