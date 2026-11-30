import type { QueuedAction, QueueStore } from './queue';

const DB_NAME = 'ascend';
const DB_VERSION = 1;
const STORE = 'outbox';

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function open(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      // The auto-increment key is the send order.
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('IndexedDB blocked'));
  });
}

/** The durable store of the queue: one object store, written with plain IndexedDB (no library). */
export function idbStore(factory: IDBFactory = indexedDB): QueueStore {
  let database: Promise<IDBDatabase> | null = null;
  const db = () => (database ??= open(factory));
  const store = async (mode: IDBTransactionMode) => (await db()).transaction(STORE, mode).objectStore(STORE);

  return {
    all: async () => promisify((await store('readonly')).getAll() as IDBRequest<QueuedAction[]>),
    add: async (action) => {
      const id = await promisify((await store('readwrite')).add(action));
      return { ...action, id: Number(id) };
    },
    put: async (action) => {
      await promisify((await store('readwrite')).put(action));
    },
    remove: async (id) => {
      await promisify((await store('readwrite')).delete(id));
    },
    clear: async () => {
      await promisify((await store('readwrite')).clear());
    },
  };
}
