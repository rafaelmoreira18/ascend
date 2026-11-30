import type { HabitKind } from './habits.js';

/** XP a new habit of each kind is worth when the user does not choose a value. */
export const DEFAULT_HABIT_XP: Record<HabitKind, number> = {
  build: 10,
  quit: 20,
  count: 10,
  timed: 15,
  weekly: 15,
};

/** Fixed awards. Habits carry their own `xp`. */
export const XP = {
  task: 15,
  morning: 20,
  wheel: 30,
  goalAchieved: 200,
  perfectDay: 25,
} as const;

export const XP_SOURCE_TYPES = ['habit', 'task', 'morning', 'wheel', 'goal', 'perfect_day'] as const;
export type XpSourceType = (typeof XP_SOURCE_TYPES)[number];
