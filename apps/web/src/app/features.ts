import { auth } from '@/features/auth';
import { goals } from '@/features/goals';
import { habits } from '@/features/habits';
import { insights } from '@/features/insights';
import { learn } from '@/features/learn';
import { morning } from '@/features/morning';
import { styleguide } from '@/features/styleguide';
import { today } from '@/features/today';
import { vision } from '@/features/vision';
import type { Feature } from './feature';

/**
 * The one place where features are registered. The router, the tab bar and the dictionaries are all
 * derived from this list: a new feature is a folder in `src/features` and a line here.
 */
export const features: readonly Feature[] = [
  auth,
  today,
  goals,
  habits,
  insights,
  learn,
  morning,
  vision,
  // The living style guide ships with development and the mock build only.
  ...(import.meta.env.DEV || import.meta.env.VITE_STYLEGUIDE === 'true' ? [styleguide] : []),
];

export const tabs = features
  .flatMap((feature) => (feature.tab ? [feature.tab] : []))
  .sort((a, b) => a.order - b.order);
