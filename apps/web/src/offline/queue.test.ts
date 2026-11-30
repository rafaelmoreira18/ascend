import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { idbStore } from './idb';
import { createQueue, memoryStore, type NewAction, type QueueEvent, type QueuedAction } from './queue';

const log = (habit: string, body: unknown, coalesce = false): NewAction => ({
  kind: 'habit-log',
  scope: `habit-log:${habit}:2026-11-30`,
  method: 'PUT',
  path: `/habits/${habit}/logs/2026-11-30`,
  body,
  coalesce,
});

function setup(options: { online?: boolean; send?: (action: QueuedAction) => Promise<unknown> } = {}) {
  let online = options.online ?? true;
  let key = 0;
  const sent: QueuedAction[] = [];
  const events: QueueEvent[] = [];
  const send = vi.fn(
    options.send ??
      (async (action: QueuedAction) => {
        sent.push(action);
        return { ok: action.id };
      }),
  );
  const store = memoryStore();
  const queue = createQueue({
    store,
    send,
    isOnline: () => online,
    newKey: () => `key-${++key}`,
    retryDelays: [],
  });
  queue.subscribe((event) => events.push(event));
  return { queue, store, send, sent, events, setOnline: (value: boolean) => (online = value) };
}

describe('offline queue', () => {
  it('sends actions one at a time, in the order they were made, each with its own idempotency key', async () => {
    const { queue, sent, events } = setup();
    await queue.enqueue(log('a', { status: 'done' }));
    await queue.enqueue(log('b', { status: 'done' }));
    await queue.enqueue(log('c', { value: 3 }));
    await queue.flush();

    expect(sent.map((action) => action.path)).toEqual([
      '/habits/a/logs/2026-11-30',
      '/habits/b/logs/2026-11-30',
      '/habits/c/logs/2026-11-30',
    ]);
    expect(new Set(sent.map((action) => action.key)).size).toBe(3);
    expect(queue.size()).toBe(0);
    expect(events.at(-1)).toEqual({ type: 'drained' });
  });

  it('keeps everything while offline and replays it in order when the connection is back', async () => {
    const { queue, sent, send, events, setOnline, store } = setup({ online: false });
    await queue.enqueue(log('a', { status: 'done' }));
    await queue.enqueue(log('b', { status: 'slipped' }));
    await queue.flush();

    expect(send).not.toHaveBeenCalled();
    expect(queue.size()).toBe(2);
    expect(await store.all()).toHaveLength(2);
    expect(events.some((event) => event.type === 'stalled')).toBe(true);

    setOnline(true);
    await queue.flush();
    expect(sent.map((action) => action.scope)).toEqual(['habit-log:a:2026-11-30', 'habit-log:b:2026-11-30']);
    expect(await store.all()).toHaveLength(0);
  });

  it('stops at a network failure, keeps the action with the same key, and retries it first', async () => {
    let fail = true;
    const attempts: string[] = [];
    const { queue } = setup({
      send: async (action) => {
        attempts.push(`${action.scope}#${action.key}`);
        if (fail) throw { transient: true };
        return {};
      },
    });
    await queue.enqueue(log('a', { status: 'done' }));
    await queue.enqueue(log('b', { status: 'done' }));
    await queue.flush();
    expect(attempts).toEqual(['habit-log:a:2026-11-30#key-1']);
    expect(queue.size()).toBe(2);

    fail = false;
    await queue.flush();
    // The retry reuses the key: if the first attempt did reach the server, the API answers from its record.
    expect(attempts).toEqual([
      'habit-log:a:2026-11-30#key-1',
      'habit-log:a:2026-11-30#key-1',
      'habit-log:b:2026-11-30#key-2',
    ]);
    expect(queue.size()).toBe(0);
  });

  it('drops an action the server refuses for good, reports it, and carries on with the rest', async () => {
    const { queue, events } = setup({
      send: async (action) => {
        if (action.scope.includes(':a:')) throw { transient: false, code: 'day_out_of_range' };
        return {};
      },
    });
    await queue.enqueue(log('a', { status: 'done' }));
    await queue.enqueue(log('b', { status: 'done' }));
    await queue.flush();

    const rejected = events.filter((event) => event.type === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(events.filter((event) => event.type === 'sent')).toHaveLength(1);
    expect(queue.size()).toBe(0);
  });

  it('coalesces waiting writes of the same scope into one request with a fresh key', async () => {
    const { queue, sent, setOnline } = setup({ online: false });
    await queue.enqueue(log('water', { value: 1 }, true));
    await queue.enqueue(log('water', { value: 2 }, true));
    await queue.enqueue(log('bed', { status: 'done' }, true));
    await queue.enqueue(log('water', { value: 3 }, true));
    expect(queue.size()).toBe(2);
    expect(queue.pendingFor('habit-log:water:2026-11-30')).toBe(1);

    setOnline(true);
    await queue.flush();
    expect(sent.map((action) => action.body)).toEqual([{ value: 3 }, { status: 'done' }]);
    // The surviving water write carries the key of its last version, not the first one's.
    expect(sent[0]?.key).toBe('key-4');
  });

  it('never rewrites the action that is already on the wire', async () => {
    let release: (() => void) | undefined;
    const bodies: unknown[] = [];
    const { queue } = setup({
      send: (action) =>
        new Promise((resolve) => {
          bodies.push(action.body);
          if (bodies.length === 1) release = () => resolve({});
          else resolve({});
        }),
    });
    await queue.enqueue(log('water', { value: 1 }, true));
    await vi.waitFor(() => expect(release).toBeDefined());
    await queue.enqueue(log('water', { value: 2 }, true));
    release?.();
    await queue.flush();
    expect(bodies).toEqual([{ value: 1 }, { value: 2 }]);
  });

  it('survives a reload: actions stored in IndexedDB are replayed by the next instance', async () => {
    const factory = new IDBFactory();
    const first = createQueue({
      store: idbStore(factory),
      send: async () => ({}),
      isOnline: () => false,
      retryDelays: [],
    });
    await first.enqueue(log('a', { status: 'done' }));
    await first.enqueue(log('b', { value: 4 }));

    const sent: QueuedAction[] = [];
    const second = createQueue({
      store: idbStore(factory),
      send: async (action) => {
        sent.push(action);
        return {};
      },
      isOnline: () => true,
      retryDelays: [],
    });
    await second.ready;
    expect(second.size()).toBe(2);
    await second.flush();
    expect(sent.map((action) => action.body)).toEqual([{ status: 'done' }, { value: 4 }]);
    expect(await idbStore(factory).all()).toEqual([]);
  });

  it('forgets everything on clear', async () => {
    const { queue, store } = setup({ online: false });
    await queue.enqueue(log('a', { status: 'done' }));
    await queue.clear();
    expect(queue.size()).toBe(0);
    expect(await store.all()).toEqual([]);
  });
});
