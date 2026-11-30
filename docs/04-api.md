# API

Base path `/api/v1`. JSON in and out. Authenticated by the `ascend_sid` cookie unless marked public.
Mutations require `X-Requested-With: ascend` and accept `Idempotency-Key`. Errors are
`application/problem+json`: `{ "type", "title", "status", "code", "detail?", "fields?" }`; the web translates
by `code`. Dates are ISO (`2026-11-30`), instants are ISO-8601 UTC. Lists are small and unpaginated unless
stated. The OpenAPI document is generated from the code (`npm run api:sync` writes
`packages/contracts`); this file is the contract the first slice is built against and the map of the rest.
`apps/api/test/docs.e2e-spec.ts` fails when a route here and a route in the code stop matching, or when
`packages/contracts/openapi.json` is not the document the code generates.

## Slice 1 — exact shapes

### Auth and profile

| Method and route | Auth | Body | Response |
|---|---|---|---|
| `POST /auth/demo` | public, rate limited | `{ timezone, locale }` | `201 Me`, sets the cookie. Creates and seeds a guest |
| `POST /auth/magic-link` | public or guest, rate limited | `{ email }` | `202 {}` always. A signed-in guest requesting it is upgraded on consume |
| `POST /auth/magic-link/consume` | public | `{ token, timezone?, locale? }` | `200 Me`, sets the cookie; `410 link_invalid`. The link is `WEB_ORIGIN/auth/link#token=...`; `timezone` and `locale` are used when it creates a new account (defaults `UTC`, `en`) |
| `POST /auth/logout` | session | — | `204` |
| `GET /me` | session | — | `Me` |
| `PATCH /me` | session | `{ displayName?, locale?, timezone?, theme?, soundEnabled? }` | `Me` |
| `DELETE /me` | session | — | `204`, deletes the account and its data |

```ts
type Me = {
  id: string; kind: 'guest' | 'member'; email: string | null; displayName: string;
  locale: 'en' | 'pt-BR'; timezone: string; theme: 'system' | 'dark' | 'light'; soundEnabled: boolean;
  expiresAt: string | null;            // guests
  onboarded: boolean;                  // has at least one wheel assessment
  progress: Progress;
};
type Progress = { xp: number; level: number; title: string; levelXp: number; levelSize: number; fraction: number };
```

### Habits

| Method and route | Body | Response |
|---|---|---|
| `GET /habits?includeArchived=` | — | `Habit[]` |
| `POST /habits` | `HabitInput` | `201 Habit` |
| `PATCH /habits/{id}` | `Partial<HabitInput>` | `Habit` |
| `POST /habits/{id}/archive` · `POST /habits/{id}/restore` | — | `Habit` |
| `PUT /habits/{id}/logs/{day}` | `{ status?: 'done' \| 'slipped' \| 'clear', value?: number }` | `HabitDay` (the server derives `partial`/`done` for count and timed from `value`) |
| `GET /habit-templates` | — | `HabitTemplate[]` |

```ts
type HabitKind = 'build' | 'quit' | 'count' | 'timed' | 'weekly';
type HabitInput = {
  name: string; detail?: string; icon: string; kind: HabitKind; target?: number; unit?: string;
  weekdays?: number[]; lifeAreaId?: string | null; goalId?: string | null; xp?: number;
};
type Habit = HabitInput & {
  id: string; systemKey: 'learn' | 'morning' | null; startedOn: string; archivedAt: string | null;
  position: number; streak: { current: number; best: number; unit: 'days' | 'weeks' };
  recentDays: Array<{ day: string; status: HabitDay['status']; scheduled: boolean }>;   // 14, oldest first
};
type HabitDay = {
  habitId: string; day: string; scheduled: boolean;
  status: 'pending' | 'done' | 'slipped' | 'partial'; value: number; target: number;
  weekCount?: number;                  // weekly habits: checks in the ISO week
  streak: Habit['streak']; xpAwarded: number; progress: Progress; perfectDay: boolean;
};
```

Notes on the shapes as implemented:

- A `Habit` in a response always has `detail` (empty when none), `target`, `weekdays`, `xp`, and
  `unit`, `lifeAreaId`, `goalId` as `string | null`. In `PATCH`, `null` clears those three.
- `PUT .../logs/{day}` states the result of the day (it is not an increment). For count and timed the
  `value` is the total of the day; `status: 'done'` alone means "reached the target". `day` goes from
  seven days back to tomorrow, else `day_out_of_range`.
- `xpAwarded` is the XP in the ledger for that habit on that day (for a weekly habit, in that ISO week).
- `recentDays` is the last 14 days ending today in the user's time zone, oldest first, in every answer
  that carries a `Habit` (`GET /today` included). `status` is what the log says and `pending` without
  one, except that a quit habit's scheduled day that ended unanswered is `done` (held), the rule its
  streak follows; `scheduled` is false on a day off and before the habit started. The rule is
  `recentDays` in `@ascend/domain`; all habits are read with one query.
- `HabitDay` without `progress`, `perfectDay` and `streak` is the schema `HabitDayState`.
- `HabitTemplate`: `{ key, kind, nameKey, detailKey, icon, target, unit, areaKey, xp }`; the texts for
  the keys are `HABIT_TEMPLATE_TEXT` in `@ascend/domain`.
- A replayed mutation answers with the header `Idempotency-Replayed: true`.

### Today

`GET /today?day=2026-11-30` returns everything the first screen needs in one request:

```ts
type Today = {
  day: string;
  progress: Progress;
  habits: Array<Habit & { today: Omit<HabitDay, 'progress' | 'perfectDay' | 'streak'> }>;   // active, in position order
  tasks: Array<{ id: string; goalId: string; goalTitle: string; title: string; dueOn: string | null; overdue: boolean; doneAt: string | null }>;
  morning: { completed: boolean };
  summary: { scheduled: number; done: number; perfectDay: boolean; dayStreak: number };  // dayStreak: consecutive perfect days
};
```

## Later slices — routes (shapes defined by the slice, then visible in OpenAPI)

| Area | Routes |
|---|---|
| Life Wheel | `GET /life-areas?includeArchived=` · `POST /life-areas` · `PATCH /life-areas/{id}` (`position` reorders) · `POST /life-areas/{id}/archive` · `POST /life-areas/{id}/restore` · `GET /wheel-assessments` (newest first, with scores, `average` and the two `lowest` areas) · `PUT /wheel-assessments/{day}` (one score per active area; awards the XP once) |
| Goals | `GET /goals?status=` (with progress and counts) · `POST /goals` · `GET /goals/{id}` (tasks, linked habits, images) · `PATCH /goals/{id}` · `POST /goals/{id}/achieve` · `POST /goals/{id}/archive` · `POST /goals/{id}/reopen` |
| Tasks | `POST /goals/{id}/tasks` · `PATCH /tasks/{id}` (`position` reorders) · `POST /tasks/{id}/done` (`{ day? }`) · `POST /tasks/{id}/undone` · `DELETE /tasks/{id}` |
| Insights | `GET /insights/overview?days=30` (completion rate and its trend, streaks, XP series, perfect days, habits ranked, weekdays) · `GET /insights/heatmap?year=` (without `year`: the 365 days ending today) · `GET /insights/wheel?days=30` (assessments over time + effort per area) · `GET /insights/goals` (progress and pace) · `GET /insights/habits/{id}?days=30`. `days` is 7, 30 or 90 |
| Morning | `GET /morning-sessions/{day}` · `PUT /morning-sessions/{day}` |
| Vision | `POST /files/upload-slots` · `POST /files/{id}/confirm` · `GET /vision-items` · `POST /vision-items` · `PATCH /vision-items/{id}` · `PUT /vision-items/order` · `DELETE /vision-items/{id}` |
| Learn | `GET /podcasts/genres` · `GET /podcasts/search?q=&genre=` · `GET /podcasts/shows/{id}?cursor=` (episodes by page) · `PUT /podcasts/follows/{showId}` · `DELETE /podcasts/follows/{showId}` · `GET /podcasts/follows` · `GET /podcasts/queue` · `PUT /podcasts/queue` · `PUT /podcasts/progress/{episodeId}` (`{ positionSeconds, durationSeconds, listenedSeconds, day }`) · `GET /podcasts/continue` |
| Ops | `GET /health` (public; database reachable). Built with slice 1: `200 { status: 'ok' }` |

## Error codes used across the API

`validation_failed` (422, with `fields`), `unauthenticated` (401), `forbidden` (403), `not_found` (404),
`conflict` (409), `idempotency_key_reused` (422), `rate_limited` (429), `link_invalid` (410),
`day_out_of_range` (422), `bad_request` (400, a body that cannot be read), `payload_too_large` (413),
`unsupported_media_type` (415), `internal` (500). Every answer carries `X-Request-Id`, the id in the
API's log lines. Feature codes
are documented in each module's README; slice 1 has `mail_unavailable` (503), `habit_kind_locked`,
`habit_system_locked` and `habit_archived` (409). The Life Wheel and goals add `life_area_minimum`,
`life_area_limit`, `life_area_archived`, `goal_achieved` and `goal_archived` (409).

`fields` maps a property path to the names of the rules it broke, which are stable and translatable:
`{ "name": ["isNotEmpty"], "weekdays": ["arrayMinSize"], "color": ["whitelistValidation"] }`.

The vision board adds `file_invalid` (422, the bytes are not the declared image), `file_not_uploaded`,
`upload_slots_exhausted`, `file_in_use` and `vision_board_full` (409).

Learn adds `catalog_unavailable` (503, the podcast directory did not answer) and `feed_unavailable`
(502, a show's feed cannot be read and nothing was stored for it). `GET /podcasts/search` takes `q` (2+
characters), `genre` (a topic key of `GET /podcasts/genres`) or both; episodes are paged 20 at a time by an
opaque `cursor`. Shapes and rules: `apps/api/src/modules/learn/README.md`.
