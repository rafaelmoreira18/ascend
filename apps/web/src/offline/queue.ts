/**
 * The offline queue. A write the user makes (a habit log today; task toggles and morning sessions later)
 * is stored first and sent second:
 *
 *  - every action carries an `Idempotency-Key`, so replaying it after a lost response is harmless: the API
 *    executes it once per key and returns the stored answer;
 *  - actions are sent one at a time, in the order they were made;
 *  - a network failure or a 5xx keeps the action and stops the run (it resumes on `online`, on focus, or
 *    after a back-off); a 4xx means the server will never accept it, so it is dropped and reported.
 *
 * The queue knows nothing about habits or React: storage and transport are injected, which is also what
 * makes it testable.
 */

export interface QueuedAction {
  id: number;
  /** Sent as `Idempotency-Key`. */
  key: string;
  /** What the action is (`habit-log`); listeners use it to decide how to apply the response. */
  kind: string;
  /** What it writes to (`habit-log:<habit>:<day>`); actions with the same scope may be coalesced. */
  scope: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: unknown;
  createdAt: number;
  attempts: number;
}

export type NewAction = Pick<QueuedAction, 'kind' | 'scope' | 'method' | 'path' | 'body'> & {
  /**
   * Replace a waiting action of the same scope instead of adding another. Right for writes that set a
   * value (a stepper tapped five times is one request), wrong for writes that append.
   */
  coalesce?: boolean;
};

export interface QueueStore {
  all(): Promise<QueuedAction[]>;
  add(action: Omit<QueuedAction, 'id'>): Promise<QueuedAction>;
  put(action: QueuedAction): Promise<void>;
  remove(id: number): Promise<void>;
  clear(): Promise<void>;
}

/** Thrown by `send`: tells the queue whether trying again can help. */
export interface SendFailure {
  transient: boolean;
}

export type QueueEvent =
  | { type: 'change'; size: number }
  | { type: 'sent'; action: QueuedAction; response: unknown }
  | { type: 'rejected'; action: QueuedAction; error: unknown }
  /** The run stopped with actions still waiting (offline or the server is failing). */
  | { type: 'stalled'; size: number; error: unknown }
  /** Everything that was waiting has been sent. */
  | { type: 'drained' };

export interface QueueOptions {
  store: QueueStore;
  send: (action: QueuedAction) => Promise<unknown>;
  isOnline?: () => boolean;
  newKey?: () => string;
  now?: () => number;
  /** Back-off per consecutive failure, in ms; the last value repeats. An empty list disables the timer. */
  retryDelays?: readonly number[];
  isTransient?: (error: unknown) => boolean;
}

export interface OfflineQueue {
  enqueue(action: NewAction): Promise<QueuedAction>;
  /** Sends what is waiting. Safe to call at any time; concurrent calls share one run. */
  flush(): Promise<void>;
  size(): number;
  pendingFor(scope: string): number;
  subscribe(listener: (event: QueueEvent) => void): () => void;
  /** Drops everything (sign-out, account deletion). */
  clear(): Promise<void>;
  /** Resolves when the stored actions have been loaded. */
  ready: Promise<void>;
}

const DEFAULT_DELAYS = [2_000, 5_000, 15_000, 30_000, 60_000] as const;

function defaultTransient(error: unknown): boolean {
  if (typeof error === 'object' && error !== null && 'transient' in error) {
    return Boolean((error as SendFailure).transient);
  }
  // An unknown failure is treated as a lost connection: keeping the action is the safe side.
  return true;
}

export function createQueue(options: QueueOptions): OfflineQueue {
  const {
    store,
    send,
    isOnline = () => (typeof navigator === 'undefined' ? true : navigator.onLine),
    newKey = () => crypto.randomUUID(),
    now = () => Date.now(),
    retryDelays = DEFAULT_DELAYS,
    isTransient = defaultTransient,
  } = options;

  let items: QueuedAction[] = [];
  let sendingId: number | null = null;
  let running: Promise<void> | null = null;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<(event: QueueEvent) => void>();

  const emit = (event: QueueEvent) => {
    for (const listener of [...listeners]) listener(event);
  };

  const ready = store
    .all()
    .then((stored) => {
      items = stored.sort((a, b) => a.id - b.id);
      if (items.length) emit({ type: 'change', size: items.length });
    })
    .catch(() => {
      items = [];
    });

  const cancelTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const scheduleRetry = () => {
    cancelTimer();
    if (retryDelays.length === 0) return;
    const delay = retryDelays[Math.min(failures, retryDelays.length) - 1] ?? retryDelays[0];
    timer = setTimeout(() => void flush(), delay);
  };

  /** Resolves to `false` when the run stopped on a failing request: looking again at once would only repeat it. */
  async function run(): Promise<boolean> {
    await ready;
    let sent = 0;
    while (items.length > 0) {
      if (!isOnline()) {
        emit({ type: 'stalled', size: items.length, error: null });
        return true;
      }
      const action = items[0] as QueuedAction;
      sendingId = action.id;
      try {
        const response = await send(action);
        items = items.filter((item) => item.id !== action.id);
        await store.remove(action.id);
        failures = 0;
        sent += 1;
        emit({ type: 'sent', action, response });
        emit({ type: 'change', size: items.length });
      } catch (error) {
        if (isTransient(error)) {
          failures += 1;
          const retried = { ...action, attempts: action.attempts + 1 };
          items = items.map((item) => (item.id === action.id ? retried : item));
          await store.put(retried).catch(() => {});
          emit({ type: 'stalled', size: items.length, error });
          scheduleRetry();
          return false;
        }
        items = items.filter((item) => item.id !== action.id);
        await store.remove(action.id);
        emit({ type: 'rejected', action, error });
        emit({ type: 'change', size: items.length });
      } finally {
        sendingId = null;
      }
    }
    if (sent > 0) emit({ type: 'drained' });
    return true;
  }

  let rerun = false;

  function flush(): Promise<void> {
    cancelTimer();
    if (running) {
      // A run may be on its way out (it saw the device offline a moment ago): ask it to look again.
      rerun = true;
      return running;
    }
    running = (async () => {
      let again = true;
      while (again) {
        rerun = false;
        again = (await run()) && rerun;
      }
    })().finally(() => {
      running = null;
    });
    return running;
  }

  async function enqueue(input: NewAction): Promise<QueuedAction> {
    await ready;
    const { coalesce, ...fields } = input;
    if (coalesce) {
      // The action being sent right now is already on the wire: only one that is still waiting can change.
      const waiting = [...items]
        .reverse()
        .find((item) => item.scope === fields.scope && item.id !== sendingId);
      if (waiting) {
        // A new body is a new request: it must not be answered with the stored response of the old key.
        const replaced: QueuedAction = { ...waiting, ...fields, key: newKey(), attempts: 0 };
        items = items.map((item) => (item.id === waiting.id ? replaced : item));
        await store.put(replaced);
        emit({ type: 'change', size: items.length });
        void flush();
        return replaced;
      }
    }
    const added = await store.add({ ...fields, key: newKey(), createdAt: now(), attempts: 0 });
    items = [...items, added];
    emit({ type: 'change', size: items.length });
    void flush();
    return added;
  }

  return {
    enqueue,
    flush,
    ready,
    size: () => items.length,
    pendingFor: (scope) => items.filter((item) => item.scope === scope).length,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async clear() {
      cancelTimer();
      items = [];
      await store.clear();
      emit({ type: 'change', size: 0 });
    },
  };
}

/** Volatile store: the fallback when IndexedDB is unavailable, and the store of the unit tests. */
export function memoryStore(initial: QueuedAction[] = []): QueueStore {
  let rows = [...initial];
  let nextId = rows.reduce((max, row) => Math.max(max, row.id), 0) + 1;
  return {
    all: async () => [...rows],
    add: async (action) => {
      const row = { ...action, id: nextId++ };
      rows.push(row);
      return row;
    },
    put: async (action) => {
      rows = rows.map((row) => (row.id === action.id ? action : row));
    },
    remove: async (id) => {
      rows = rows.filter((row) => row.id !== id);
    },
    clear: async () => {
      rows = [];
    },
  };
}
