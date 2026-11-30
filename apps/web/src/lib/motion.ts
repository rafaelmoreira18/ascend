import { useSyncExternalStore } from 'react';

const query = '(prefers-reduced-motion: reduce)';

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia?.(query);
  media?.addEventListener('change', onChange);
  return () => media?.removeEventListener('change', onChange);
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
}

/** Reactive `prefers-reduced-motion`. Animations that are more than a fade consult it. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}

/** The timings of the UI guide, in seconds (what `motion` expects). */
export const timing = {
  tap: 0.18,
  slide: 0.32,
  ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
  /** Check-ins use a spring: quick, with a single small overshoot. */
  spring: { type: 'spring' as const, stiffness: 520, damping: 26, mass: 0.7 },
};
