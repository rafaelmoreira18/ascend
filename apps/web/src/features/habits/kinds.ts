import { HABIT_KINDS } from '@ascend/domain';
import type { HabitKind } from '@/api/types';
import type { IconName } from '@/ui';

export const KINDS: readonly HabitKind[] = HABIT_KINDS;

export const KIND_ICONS: Record<HabitKind, IconName> = {
  build: 'check',
  quit: 'shield',
  count: 'hash',
  timed: 'timer',
  weekly: 'calendar',
};

/** How much one tap of the plus adds: single units for counts, sensible chunks of minutes for time. */
export function stepFor(kind: HabitKind, target: number): number {
  if (kind !== 'timed') return 1;
  if (target <= 5) return 1;
  return target <= 45 ? 5 : 15;
}
