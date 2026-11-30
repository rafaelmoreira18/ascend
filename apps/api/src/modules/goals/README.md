# goals

Owns `goals` and `goal_tasks`. The rules shared with the web (progress, transitions, the completion
rate of a habit, moving an item in a list) are in `@ascend/domain` (`goals.ts`).

## Routes

| Route                                                 | Notes                                                                                              |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `GET /goals?status=`                                  | `Goal[]` in position order, with `taskTotal`, `taskDone`, `progress`, `habitCount`, `habitRate`      |
| `POST /goals`                                         | `GoalInput` (`title`, `result`, `purpose` required) -> `201 GoalDetail`                            |
| `GET /goals/{id}`                                     | `GoalDetail`: the goal, its `tasks` in order and the linked `habits` (streak, 30-day rate)         |
| `PATCH /goals/{id}`                                   | Partial `GoalInput`; `null` clears `targetDate`, `lifeAreaId`, `imageFileId`                       |
| `POST /goals/{id}/achieve` · `/archive` · `/reopen`   | `GoalResult`: the goal plus `xpAwarded` and `account` (the user's `Progress`)                      |
| `POST /goals/{id}/tasks`                              | `{ title, dueOn? }` -> `201 Task`, at the end                                                      |
| `PATCH /tasks/{id}`                                   | `{ title?, dueOn?, position? }`; `dueOn: null` clears the date, `position` moves the task          |
| `POST /tasks/{id}/done`                               | `{ day? }` -> `TaskResult` (`Task` plus `xpAwarded`, `progress`)                                   |
| `POST /tasks/{id}/undone`                             | `TaskResult`                                                                                       |
| `DELETE /tasks/{id}`                                  | `204`                                                                                              |

Error codes: `goal_achieved` and `goal_archived` (409: reopen the goal before archiving or achieving
it), `day_out_of_range` (422), `validation_failed` with `fields` (`lifeAreaId: ['notFound']`,
`imageFileId: ['notFound']` for an id that is not the user's own).

## Rules

- **Progress** is done tasks over total tasks, 0 without tasks. **`habitRate`** is the average, over the
  active habits linked to the goal, of the share of expected check-ins done in the last 30 days. It
  follows the streak rules: only scheduled days count, an open today (or week) is left out, a quit
  habit holds on every finished day without a slip. `null` when nothing was expected yet.
- **Status**: `active -> achieved | archived`, and `reopen` brings either back to `active`. Asking for
  the state the goal is already in answers 200 and changes nothing, so a replay is harmless.
- **XP**: achieving awards 200 on the day it happens; reopening an achieved goal removes it. A task done
  awards 15 on the user's day sent in `done` (default today); `undone` removes it. All through
  `XpService`.
- **A done task stays done**: a second `done`, even with another day, changes nothing (the first check
  wins). That is what makes the offline queue safe to replay without an idempotency key.
- **Order**: task positions are dense per goal. Every task write locks the goal row first, so a reorder
  and a new task cannot interleave.

## Decisions

- **Linked habits are read through `HabitReader`**, never from the habits tables: this module owns only
  its two tables. Today, as a read model, reads `goal_tasks` directly; its query was checked against
  rows written through these routes (`test/goals.e2e-spec.ts`) and needed no change.
- **Deleting a task is not undoing it**: a task that was done keeps the XP it earned.
- **Tasks can be edited and checked whatever the status of the goal.** Today only lists tasks of active
  goals, so an archived goal goes quiet without its tasks being frozen.
- **No route deletes a goal**: archive is the way out, and it keeps the history that Insights reads.
- **Images**: a goal carries `imageFileId` (composite foreign key to `files`). Turning it into a URL
  belongs to the module that owns uploads; `GET /goals/{id}` therefore does not list images yet.
- Reordering goals among themselves is not offered: they are grouped by life area on screen.
