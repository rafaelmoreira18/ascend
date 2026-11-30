# morning

Owns `morning_sessions`: one guided session per user and day.

## Routes

| Route                          | Notes                                                                                          |
| ------------------------------ | ---------------------------------------------------------------------------------------------- |
| `GET /morning-sessions/{day}`  | `MorningSession { day, gratitudes, outcomes, durationSeconds, completedAt, xpAwarded }`. A day without a session answers with an empty one |
| `PUT /morning-sessions/{day}`  | `{ gratitudes?, outcomes?, durationSeconds?, completed? }` -> the session plus `progress`     |

`day` goes from seven days back to tomorrow (`day_out_of_range`, 422). Lists hold up to three lines of
up to 280 characters; lines are trimmed and blank ones dropped.

## Rules

- `PUT` is a partial save: a field that is not sent keeps its value; the duration never goes back.
- `completed: true` finishes the session. In the same transaction it awards the session XP
  (`XpService.award`, source `morning`, 20) and marks the `morning` system habit done for that day
  through `HabitLogsService.put`, which also settles the streak and the perfect-day bonus.
- Both effects are idempotent, so the offline queue may replay a finished session.
- A finished session stays finished: `completed: false` later changes the texts, not the state.
- A user who archived the `morning` habit still gets the session XP; there is no habit to mark.

## Decisions

- The habit is worth 0 XP by itself (see `habits`): the session is what pays.
- "Not started" is a state, not a 404, so the web needs no special case for the first visit of a day.
