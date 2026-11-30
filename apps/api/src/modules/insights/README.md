# insights

The read model behind the Insights tab. It owns no table and never writes: it reads `habits`,
`habit_logs`, `xp_events`, `goals`, `goal_tasks`, `life_areas`, `wheel_assessments` and `wheel_scores`
directly, as the architecture allows a read model to do, and reuses `XpService` for the level.

Every number is computed by PostgreSQL. The service only picks the period, runs the queries inside the
request's transaction (so row level security scopes them) and shapes rows into the answer.

## Routes

| Route                              | Answer                                                                                              |
| ---------------------------------- | --------------------------------------------------------------------------------------------------- |
| `GET /insights/overview?days=30`   | `InsightsOverview`: completion rate and its change against the period before, perfect-day streak (current, best), perfect days, XP (total, previous, per day), level progress, one entry per day, habits ranked best to weakest, completion by weekday |
| `GET /insights/heatmap?year=2026`  | `InsightsHeatmap`: one `InsightsDay` per day (share of scheduled habits done, XP, perfect). A calendar year cut at today; without `year`, the 365 days ending today |
| `GET /insights/wheel?days=30`      | `InsightsWheel`: every assessment with its scores and their change since the first and since the previous one; per area, first and latest score and the effort of the period (habit check-ins, tasks done, share) |
| `GET /insights/goals`              | `InsightsGoal[]`: active goals with progress, share of time elapsed, pace, projected finish, and the 30-day completion of their linked habits |
| `GET /insights/habits/{id}?days=30` | `InsightsHabit`: history strip (one state per day), streak, completion, completion by weekday, and for count and timed habits the totals of the values |

`days` is `7`, `30` (default) or `90`; `year` is `2000..2100`. Anything else is `422 validation_failed`
(`fields.days: ['isIn']`, `fields.year: ['min']`...). An unknown or foreign habit is `404 not_found`.
No feature-specific error codes.

## Rules

- **Days are the user's.** Logs, XP and tasks are stored with the user's local date, so the only
  clock involved is "what day is it for this person": `dayOf(now, user.timezone)`. The two instants the
  queries read (`habits.archived_at`, `goals.created_at`) are converted with `AT TIME ZONE` to the user's
  zone. Day series are built with integer offsets from a date, never with timestamps.
- **Schedule-aware.** A habit is expected on its weekdays, from the day it started until the day before
  it was archived. A day off is not a row, so it can never be a miss.
- **Today is open.** What is still pending today is neither done nor missed: it stays out of every rate,
  the same way it does not break a streak. Today counts once it is done (or slipped).
- **Done means the log says `done`**, the rule of the day ring. A quit habit nobody answered for is not
  counted as done in a rate (its streak, which follows the domain rule, still treats the day as held).
- **Weekly habits are judged by the week** (ADR 11): they stay out of day rates, the heatmap and the
  weekday profile. In the ranking and in their own detail they are counted in ISO weeks: a week counts
  once it has closed inside the period, the current week only once its target is met.
- **Perfect days come from the ledger** (`xp_events.source_type = 'perfect_day'`), so Insights and
  Today always agree on which days were perfect.
- **Pace of a goal**: progress (tasks done / tasks) against the share of time elapsed between the day
  the goal was created and its target date. Within 10 points it is `on_track`, beyond that `ahead` or
  `behind`; `overdue` past the target date, `open` without one, `unplanned` without tasks, `complete`
  with every task done.

## Queries

One statement per file in `sql/`, each with a comment that says what it computes and what its
parameters are. Two common table expressions are shared as fragments.

| File | Computes | Technique |
| --- | --- | --- |
| `habit-days.cte.ts` | `habit_days`: one row per habit and day it was expected and settled | `generate_series` joined to the schedule |
| `period-summary.sql.ts` | totals of a period and of the period before, in one pass | `count(*) FILTER` |
| `daily-series.sql.ts` | one row per day, no gaps: expected, done, rate, XP, perfect | series left-joined to two aggregates |
| `day-streak.sql.ts` | current and best run of perfect days | gaps and islands with a running count |
| `habit-ranking.sql.ts` | every habit's completion, ranked; weekly habits by ISO week | `UNION ALL`, `LATERAL`, `row_number()` |
| `weekday-profile.sql.ts` | completion by weekday, always seven rows, ranked | `rank()` over an aggregate |
| `first-day.sql.ts` | earliest day with anything on it | |
| `wheel-history.sql.ts` | assessments with change since the first and the previous | named window, `first_value()`, `lag()` |
| `area-effort.sql.ts` | check-ins and tasks done per life area, and each area's share | pre-aggregated joins, `sum() OVER ()` |
| `goal-pace.sql.ts` | progress, elapsed, pace and projection of active goals | `CASE` over date arithmetic |
| `habit-calendar.cte.ts` | `calendar`: every day of one habit with its state | `LATERAL` series |
| `habit-history.sql.ts` · `habit-weekdays.sql.ts` · `habit-values.sql.ts` | the parts of the habit detail | |
| `habit-streak.sql.ts` | current and best streak of a habit, daily or weekly | gaps and islands |

## Decisions

- **Streaks are computed twice on purpose.** `@ascend/domain` has `computeStreak`, used by Habits and by
  the optimistic update in the web. Here the same rules are written in SQL, and
  `test/insights-demo.e2e-spec.ts` asserts that both give the same answer for every habit of a demo
  account, and that the perfect-day streak equals the one Today shows. The domain stays the reference.
- **Index use is tested.** The two heaviest statements (the year of the heatmap and the summary of two
  90-day periods) are run through `EXPLAIN` on seeded demo accounts; the test fails if `habit_logs` or
  `xp_events` is read by a sequential scan instead of `habit_logs_user_day` / `xp_events_user_day`.
- **No cache, no materialized view.** An overview is six short statements over a few hundred rows of
  one user (about 3 ms in all on demo data); a cache would only add a way to be stale after a check-in.
- **The heatmap defaults to the last 365 days** instead of the calendar year, so January does not open
  on an empty grid. `?year=` gives a calendar year, and `firstDay` tells the client how far back to offer.
- **The habit's completion in its detail comes from the ranking query**, not from a second formula, so
  the detail and the list can never disagree.
- **Archived areas** are left out of the wheel; archived habits keep counting for the days they were live.
