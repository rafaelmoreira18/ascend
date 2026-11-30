# xp

Owns `xp_events`, the ledger. XP is never a counter: one row per award, unique per
`(user, source_type, source_id, day)`; totals and levels are a sum. No routes: progress is returned
inside `Me`, `Today` and `HabitDay`.

## Service (what other modules call)

| Method                                                        | Use                                                                |
| ------------------------------------------------------------- | ------------------------------------------------------------------ |
| `award(source, amount)`                                       | Idempotent: a second call for the same source and day does nothing |
| `revoke(source)`                                              | Undo: deletes the row                                              |
| `reconcile(source, amount)`                                   | Makes the row exist exactly when `amount > 0`                      |
| `progress()` / `total()`                                      | `Progress` of the current user (level math from `@ascend/domain`)  |
| `awardedOn`, `awardedBetween`, `awardsBetween`, `daysAwarded` | Reads for the read models                                          |

`source` is `{ sourceType, sourceId, day }`. Source types and amounts: `habit` (the habit's `xp`), `task`
15, `morning` 20, `wheel` 30, `goal` 200, `perfect_day` 25 (its `sourceId` is the user id). The fixed
amounts are `XP` in `@ascend/domain`.

## Decisions

- The amount is fixed when awarded: changing a habit's `xp` later does not rewrite history.
- `Progress.title` is the English title; `levelTitleKey(level)` in `@ascend/domain` gives the key to
  translate it.
