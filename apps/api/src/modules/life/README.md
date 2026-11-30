# life

Owns the Life Wheel: `life_areas`, `wheel_assessments`, `wheel_scores`. The rules shared with the web
(what an assessment must contain, the two lowest areas, the slug of a new area) are in `@ascend/domain`
(`wheel.ts`).

## Routes

| Route                                        | Notes                                                                                               |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `GET /life-areas?includeArchived=`           | `LifeArea[]`: active areas in wheel order, then the archived ones                                   |
| `POST /life-areas`                           | `{ name, color, icon? }` -> `201 LifeArea`, at the end of the wheel. `key` is a slug of the name    |
| `PATCH /life-areas/{id}`                     | `{ name?, color?, icon?, position? }`. `position` moves the area and shifts the others              |
| `POST /life-areas/{id}/archive` · `/restore` | `LifeArea`. Repeating either changes nothing                                                        |
| `GET /wheel-assessments`                     | `WheelAssessment[]`, newest first, each with `scores`, `average` and `lowest`                       |
| `PUT /wheel-assessments/{day}`               | `{ scores: [{ lifeAreaId, score }], note? }` -> `WheelAssessmentResult` (adds `xpAwarded`, `progress`) |

Error codes: `life_area_minimum` (409, archiving would leave fewer than 3 areas), `life_area_limit` (409,
more than 14 active areas), `life_area_archived` (409, moving an archived area), `day_out_of_range`
(422), `validation_failed` with `fields.scores` naming the rule: `incomplete`, `unknownArea`,
`duplicateArea`, `scoreOutOfRange`.

## Rules

- **An assessment scores every active area exactly once**, 0 to 10, and there is at most one per day:
  `PUT` states the assessment of the day, so a second write replaces scores and note and keeps the id.
- **XP**: 30 for the assessment, through `XpService`, once per assessment and day. Replacing the scores
  does not award again.
- **`lowest`** is the two lowest areas that are still active, lowest first; ties go to the area that
  comes first in the wheel. It is computed on read, so archiving an area changes the suggestion of past
  assessments without rewriting them.
- **Archiving** takes an area out of the wheel and of the next assessments. Its goals, habits and past
  scores stay. The wheel keeps between 3 and 14 active areas: fewer is not a shape, more is not
  readable on a phone.
- **Order**: `position` is dense (0..n-1) among the active areas. Creating, moving, archiving and
  restoring lock all the areas of the user and renumber them, so concurrent requests cannot leave gaps.

## Service used by other modules

| Method                      | Used by                                                                    |
| --------------------------- | -------------------------------------------------------------------------- |
| `provisionDefaults(locale)` | Account creation: the eleven default areas, named in the user's language   |
| `hasAssessment()`           | `Me.onboarded`: the first assessment is what ends onboarding               |

## Decisions

- Area names are stored as text in the language the account was created in, because users can rename
  them; `key` stays stable (`health`, `career`...) and is what templates and the demo refer to.
- Reordering is `PATCH { position }`, not a separate route: one area moves, the server renumbers.
- `restore` is not in the first route map of `docs/04-api.md`; it was added with this module because an
  archive that cannot be undone would make people afraid to use it.
- There is no route to delete an assessment or an area: history is what the wheel over time is made of.
- The day follows the common rule (seven days back to tomorrow), so an assessment made offline or late
  at night can still be written to the day it belongs to.
