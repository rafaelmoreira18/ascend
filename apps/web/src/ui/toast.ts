import { create } from 'zustand';

export type ToastTone = 'neutral' | 'success' | 'danger' | 'xp';

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  /** Milliseconds on screen; `0` keeps it until dismissed (update prompts). */
  duration: number;
  action?: { label: string; run: () => void };
}

interface ToastState {
  items: ToastItem[];
  push: (
    toast: Omit<ToastItem, 'id' | 'tone' | 'duration'> & Partial<Pick<ToastItem, 'tone' | 'duration'>>,
  ) => number;
  dismiss: (id: number) => void;
}

let nextId = 1;

export const useToasts = create<ToastState>((set) => ({
  items: [],
  push: (toast) => {
    const id = nextId++;
    const item: ToastItem = { tone: 'neutral', duration: 3200, ...toast, id };
    // Three at most: a queue of old messages is noise on a phone.
    set((state) => ({ items: [...state.items, item].slice(-3) }));
    return id;
  },
  dismiss: (id) => set((state) => ({ items: state.items.filter((item) => item.id !== id) })),
}));

/** Imperative entry point for code outside React (the offline queue, the service worker). */
export function toast(
  message: string,
  options: Partial<Pick<ToastItem, 'tone' | 'duration' | 'action'>> = {},
): number {
  return useToasts.getState().push({ message, ...options });
}
