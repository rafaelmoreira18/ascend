# habits

Owns `habits`, `habit_logs` and the shared `habit_templates` catalog. Rules shared with the web
(schedule, streaks, how an input becomes a log, the perfect day) come from `@ascend/domain`.

## Routes

| Route                                    | Notes                                                                                        |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| `GET /habits?includeArchived=`           | `Habit[]` in position order, each with its streak and `recentDays`                           |
| `POST /habits`                           | `HabitInput` -> `201 Habit`. Starts today, appended at the end                               |
| `PATCH /habits/{id}`                     | Partial `HabitInput`. `null` clears `unit`, `lifeAreaId`, `goalId`                           |
| `POST /habits/{id}/archive` · `/restore` | `Habit`                                                                                      |
| `PUT /habits/{id}/logs/{day}`            | `{ status?: 'done' \| 'slipped' \| 'clear', value? }` -> `HabitDay`                          |
| `GET /habit-templates`                   | `HabitTemplate[]`; names are i18n keys resolved by `HABIT_TEMPLATE_TEXT` in `@ascend/domain` |

Error codes: `habit_kind_locked` (409, the kind cannot change), `habit_system_locked` (409, XP of a
system habit), `habit_archived` (409, logging an archived habit), `day_out_of_range` (422, outside seven
days back to tomorrow), `validation_failed` with `fields` (`target: ['outOfRange']`,
`lifeAreaId: ['notFound']`, `status: ['status_not_allowed']`, `value: ['value_not_allowed']`...).

## Logging a day

`PUT` states the result of the day, it is not an increment, so repeating it is harmless.

| Kind          | Input                                                               | Stored                                          |
| ------------- | ------------------------------------------------------------------- | ----------------------------------------------- |
| build, weekly | `done` / `clear`                                                    | `done` (value 1) or no row                      |
| quit          | `done` (held) / `slipped` / `clear`                                 | `done`, `slipped` or no row                     |
| count, timed  | `value` (total of the day); `done` alone means "reached the target" | `0` no row, below target `partial`, else `done` |

In the same transaction the write brings the ledger up to date (`DayReconciler`):

- the habit's XP exists on each day it is `done`; a weekly habit earns once per ISO week, on the day of
  the check that reached the target (the day is derived from the logs, so undo moves or removes it);
- the perfect-day bonus exists while every scheduled habit of the day is done. It is re-evaluated for
  today when a habit is created, changed, archived or restored.

`xpAwarded` is the XP in the ledger for the habit on that day (in that ISO week for a weekly habit).

## Decisions

- **Weekly habits stay out of the day ring and of the perfect day.** They are judged by the week:
  missing the gym on Monday must not make Monday imperfect.
- **Quit streak** counts scheduled days since the last slip. A day nobody logged counts as held once it
  is over; today counts once it is held; a slip on any day resets the run.
- **The kind is fixed** after creation: logs of one kind mean nothing under another.
- **System habits** (`morning`, `learn`) are ordinary habits created with the account. They can be
  logged by hand until the slices that feed them arrive, and afterwards too. `morning` is worth 0 XP as
  a habit, because the morning session itself awards its XP; its `xp` cannot be changed.
- **A new target** of a count or timed habit re-judges today's log only; past days keep their verdict.
- **Logging a day before the habit started** moves `startedOn` back to that day.
- **Life area and goal** are checked by composite foreign keys `(user_id, id)`; an id that is not the
  user's own answers 422 with the field named.
- **`recentDays`** (every `Habit`): the 14 days ending today, oldest first, as `{ day, status, scheduled }`,
  computed by `recentDays` of `@ascend/domain` from the logs already loaded for the streaks (one query for
  all habits). A quit habit's scheduled day that ended without an answer reads `done`, so the strip
  agrees with the streak; `HabitDayState.status` of the same day stays `pending`, because that one
  states what is stored.
- Streaks are computed from the full log history on each read (a few hundred rows per habit per year).
  If that ever shows up in a profile, cache the streak on the habit row.
