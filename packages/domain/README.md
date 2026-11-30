# @ascend/domain

Pure rules shared by the API and the web. No dependencies, no I/O, no framework: plain functions and
constants with unit tests (`npm run test -w @ascend/domain`).

| File | What it holds |
|---|---|
| `day.ts` | A day is an ISO date string in the user's time zone. `dayOf(instant, timeZone)`, `addDays`, `daysBetween`, `weekdayOf` (0 = Sunday), ISO weeks (`isoWeekStart`, `isoWeek`, `isoWeekKey`), `isWritableDay` (seven days back to tomorrow), `isValidTimeZone` |
| `level.ts` | `levelThreshold(n) = 250 * n * (n - 1)`, `levelForXp`, `progressFor(xp)`, `levelTitle`, `levelTitleKey`, `LEVEL_TITLES` |
| `xp.ts` | `DEFAULT_HABIT_XP` per kind and the fixed awards `XP` (task, morning, wheel, goal, perfect day) |
| `habits.ts` | Kinds, target and weekday normalisation, `isScheduledOn`, `resolveLog` (input to stored log, per kind), `computeStreak` (five kinds), `weekCount`, `weeklyAwardDay`, `summarizeDay`, `perfectDayStreak` |
| `life-areas.ts` | The eleven default areas (key, colour, icon, names) and the palette |
| `templates.ts` | The habit-template catalog and its texts in `en` and `pt-BR` (`HABIT_TEMPLATE_TEXT`) |
| `icons.ts` | `ICON_NAMES`: the names habits, areas and templates may store |
| `locale.ts` | `LOCALES`, `THEMES` |

The rules themselves are written next to the functions; the short version:

- A habit is expected on its weekdays from the day it started. A day off neither breaks nor extends a
  streak, and today does not break one while it is still open.
- `quit` counts scheduled days since the last slip; `weekly` counts ISO weeks that reached the target.
- Weekly habits are judged by the week, so they stay out of the day ring and of the perfect day.

## Build

`npm run build -w @ascend/domain` compiles `src` twice: `dist/cjs` (the API, CommonJS) and `dist/esm`
(ES modules). `exports` also has a `source` condition that points at `src/index.ts`, which the web uses
so that it needs no build step. The API's `dev`, `build`, `typecheck` and `e2e` scripts build this
package first.

Ported from the original macOS app: the level curve and titles, the day-key arithmetic and the streak
idea. Not ported: its personal habit list and texts.
