import { create } from 'zustand';

interface Connectivity {
  /** The device reports a connection and the last request did not fail at the network level. */
  online: boolean;
  /** Writes waiting in the offline queue. */
  pending: number;
  set: (patch: Partial<Pick<Connectivity, 'online' | 'pending'>>) => void;
}

/** What the offline indicator shows. Fed by the browser's events and by the queue. */
export const useConnectivity = create<Connectivity>((set) => ({
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  pending: 0,
  set: (patch) => set(patch),
}));
