/**
 * The contract of the API as TypeScript types, generated from its OpenAPI document.
 *
 * - Named types for every schema: `import type { Me, Habit, HabitDay, Today, Problem } from '@ascend/contracts'`.
 * - `paths`, `operations` and `components` for typed clients (for example `openapi-fetch`).
 *
 * Regenerate with `npm run api:sync` after changing a route or a DTO; never edit `src/generated` by hand.
 */
export type * from './generated/schemas';
export type { components, operations, paths } from './generated/api';

import type { components } from './generated/api';

type Schemas = components['schemas'];

/** `Habit['streak']`, by its own name. */
export type Streak = Schemas['HabitStreak'];

/** The stable error codes shared by every route; feature codes are listed in each module's README. */
export type ProblemCode =
  | 'validation_failed'
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'idempotency_key_reused'
  | 'rate_limited'
  | 'link_invalid'
  | 'day_out_of_range'
  | 'bad_request'
  | 'mail_unavailable'
  | 'habit_kind_locked'
  | 'habit_system_locked'
  | 'habit_archived'
  | 'catalog_unavailable'
  | 'feed_unavailable'
  | 'life_area_minimum'
  | 'life_area_limit'
  | 'life_area_archived'
  | 'goal_achieved'
  | 'goal_archived'
  | 'internal';

/** Name of the session cookie and of the header every mutation must carry. */
export const SESSION_COOKIE = 'ascend_sid';
export const CSRF_HEADER = { name: 'X-Requested-With', value: 'ascend' } as const;
