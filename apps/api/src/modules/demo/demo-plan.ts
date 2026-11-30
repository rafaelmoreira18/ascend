import type { Day } from '@ascend/domain';
import { addDays } from '@ascend/domain';
import type { DemoDay } from './demo-seed.types';
import { DEMO_HISTORY_DAYS } from './demo-seed.types';

/** The days right before today are all great, so the visitor arrives in the middle of a streak. */
const CLOSING_STREAK_DAYS = 4;

/**
 * Invents how each day of the history went. The story is one of improvement: at the start great days
 * are rare and bad days common, by the end it is the other way around.
 */
export function planDays(today: Day, random: () => number): DemoDay[] {
  const last = DEMO_HISTORY_DAYS - 1;
  const days: DemoDay[] = [];
  for (let index = 0; index <= last; index += 1) {
    const progress = index / last;
    const roll = random();
    const greatChance = 0.04 + 0.3 * progress;
    const offChance = 0.22 - 0.16 * progress;
    let mood: DemoDay['mood'] =
      roll < greatChance ? 'great' : roll < greatChance + offChance ? 'off' : 'normal';
    if (index === last) mood = 'normal';
    else if (index >= last - CLOSING_STREAK_DAYS) mood = 'great';
    days.push({ day: addDays(today, index - last), index, progress, mood, isToday: index === last });
  }
  return days;
}
