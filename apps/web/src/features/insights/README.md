# insights

The Insights tab: what the logged days add up to. It only reads; every number comes from the API's
`insights` module (`GET /insights/*`) and nothing is recomputed here.

## Screen

`/insights` (`InsightsScreen.tsx`), top to bottom on a phone:

| Card | Shows | Chart |
| --- | --- | --- |
| Period switch | 7, 30 or 90 days ending today; drives every card except the year and the goals | `Segmented` |
| `CompletionHero` | completion rate with its change against the period before; day streak, perfect days, XP, level | `ProgressRing` (the one luminous element) |
| `XpCard` | XP per day; drag, tap or use the arrow keys to read a day | `AreaChart` |
| `YearCard` | the last 12 months, one square a day; tap a day for its numbers; earlier years when they exist | `DayHeatmap` |
| `WheelCard` | the latest Life Wheel over earlier assessments (the legend switches them), and each area's change | `Radar` |
| `EffortCard` | effort per area next to its wheel score, with the finding in a sentence | `BarList` |
| `GoalsPaceCard` | progress of each goal against where the calendar is | bar with a marker |
| `HabitsCard` | habits ranked by completion, best and weakest named; completion by weekday | bars, `WeekdayColumns` |
| `HabitInsightSheet` | one habit: streaks, completion, calendar of the period, weekdays, values logged | `HabitCalendar`, `AreaChart` |

From 900 px the screen leaves the shell's phone-wide column and lays the cards out in two columns, up to
960 px wide (docs/05-ui.md).

## Files

- `api.ts`: query keys and hooks. Queries are stale at once (insights derive from everything else) and
  keep the previous answer on screen while a new period loads.
- `model.ts`: what the screen derives before drawing (radar layers, the effort finding, calendar rows,
  the blank-account test). Pure, covered by `model.test.ts`.
- `format.ts`: date and number formatting for this screen.
- `components/`: one file per card; `cards.test.tsx` covers the ones that hold logic.
- Charts added to the design system for this screen: `ui/charts/AreaChart`, `BarList`, `DayHeatmap`,
  with their geometry in `ui/charts/series.ts` (tested).

## Rules

- **Every chart can be read without seeing it.** Each has a text summary (`aria-label` or a hidden
  caption, the area chart and the radar also a hidden table), and none encodes meaning by colour alone:
  perfect days carry a dot, the two bars of the effort chart differ in shape, calendar states differ in
  shape, trends carry an arrow and words.
- **Motion** is an entrance only (rings sweep, lines draw, bars grow, squares fade in by column) and is
  skipped under `prefers-reduced-motion`.
- **Empty states.** A brand-new account (nothing settled, nothing earned) gets one explanation with the
  way to start instead of charts of zeros. Each card also has its own: no XP in the period, no
  assessment, a single assessment, no effort, no goals, no habits.
- `null` is not zero: a rate of `null` (nothing was expected) is drawn as a dash or a stub, never as 0%.

## Decisions

- The habit detail is a sheet over the list, not a route: it is a glance, and the period stays shared
  with the screen.
- `DayHeatmap` is a new chart beside `Heatmap` rather than a change to it: it adds selection, marks and
  weekday labels without touching the primitive other screens already use.
- The radar overlays at most the four most recent assessments and starts with only the oldest of them
  switched on, so the first read is "then against now".
- Nothing here is optimistic or queued offline: the screen has no writes. Offline it shows the last
  answers the service worker cached.
