# @ascend/contracts

The contract of the API as data and as types, generated from the code of `apps/api`.

| File | Content |
|---|---|
| `openapi.json` | The OpenAPI 3 document |
| `src/generated/api.ts` | `paths`, `operations`, `components` (openapi-typescript) |
| `src/generated/schemas.ts` | One named type per schema: `Me`, `Progress`, `Habit`, `HabitInput`, `HabitPatch`, `HabitDay`, `HabitDayState`, `HabitTemplate`, `Today`, `TodayHabit`, `TodayTask`, `Problem`... |
| `src/index.ts` | Re-exports the above, plus `ProblemCode`, `Streak`, `SESSION_COOKIE` and `CSRF_HEADER` |

```ts
import type { Habit, HabitDay, Me, Problem, Today } from '@ascend/contracts';
```

## Regenerating

```
node scripts/heavy.mjs -- npm run api:sync
```

`scripts/api-sync.mjs` builds `@ascend/domain`, assembles the API in-process in offline mode (no server,
no database), writes `openapi.json`, runs openapi-typescript and writes the named types. Run it after
changing a route or a DTO and commit the result; `src/generated` is never edited by hand. A schema gets
its name from `@ApiSchema({ name })` on the DTO class.
