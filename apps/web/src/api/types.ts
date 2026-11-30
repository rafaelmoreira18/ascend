/**
 * The API types the web uses. They are the generated ones of `@ascend/contracts` (OpenAPI of the running
 * API); nothing here is written by hand. The few aliases keep the names the app reads best.
 */
export type {
  DemoRequest,
  Habit,
  HabitDay,
  HabitInput,
  HabitKind,
  HabitLogInput,
  HabitPatch,
  HabitTemplate,
  Locale,
  MagicLinkConsumeRequest,
  MagicLinkRequest,
  Me,
  Problem,
  ProblemCode,
  Progress,
  Streak,
  Theme,
  Today,
  TodayHabit,
  TodayTask,
} from '@ascend/contracts';

import type { HabitDayState, MeUpdate } from '@ascend/contracts';

/** Body of `PATCH /me`. */
export type MePatch = MeUpdate;

/** A habit's state on one day, as `GET /today` embeds it (a `HabitDay` without the account-wide fields). */
export type HabitToday = HabitDayState;
