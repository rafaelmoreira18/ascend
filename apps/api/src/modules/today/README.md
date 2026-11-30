# today

The read model of the first screen. Owns no table and never writes. As a read model it may read the
tables of other modules: it queries `goal_tasks`, `goals` and `morning_sessions` directly, and reuses
`HabitReader` and `XpService` for the rest.

## Route

`GET /today?day=YYYY-MM-DD` -> `Today`. `day` defaults to today in the user's time zone and accepts the
same window as habit logs (seven days back to tomorrow), else 422 `day_out_of_range`.

| Field               | Content                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------- |
| `progress`          | XP, level and title                                                                       |
| `habits`            | Active habits in position order, each a `Habit` (with `recentDays`) plus `today`          |
| `tasks`             | Tasks of active goals that are open and due on or before the day, or were done on the day |
| `morning.completed` | The morning session of the day is completed                                               |
| `summary`           | `scheduled`, `done`, `perfectDay` for the day; `dayStreak`                                |

## Decisions

- `summary` counts the habits expected on the day; weekly habits are judged by the week and stay out.
- `streak` and `dayStreak` are always as of the real today, whatever day is on screen.
- `dayStreak` is the run of consecutive perfect days. Today does not break it while it is open, and a
  day with nothing scheduled neither breaks nor extends it.
- One request is one transaction and eight short queries; nothing is cached.
