# @ascend/web

The Ascend PWA: React 19, Vite, TypeScript (strict), Tailwind 4 driven by CSS-variable tokens, React Router 7
(lazy route per tab), TanStack Query, Zustand, `motion`, react-i18next (`en`, `pt-BR`), vite-plugin-pwa.
The design brief is [docs/05-ui.md](../../docs/05-ui.md); the API contract is [docs/04-api.md](../../docs/04-api.md).

## Running

Heavy commands go through the lock, from the repository root:

| Command | What it does |
|---|---|
| `node scripts/heavy.mjs -- npm run web` | Dev server on http://localhost:4400, `/api` proxied to the API on 3200 |
| `node scripts/heavy.mjs -- npm run dev:mock -w @ascend/web` | Same, against the in-memory API (`src/api/mock`): no backend needed, every tab has data |
| `node scripts/heavy.mjs -- npm run build -w @ascend/web` | Production build in `dist/` |
| `npm run size -w @ascend/web` | Gzip size of the initial JS against the 200 KB budget (fails when over) |
| `node scripts/heavy.mjs --timeout=25 -- npm run e2e:web` | Browser suite (Playwright): phone 390x844 and desktop, with the axe pass. Boots its own stack, see [Browser tests](#browser-tests) |
| `node scripts/heavy.mjs -- npm run lighthouse -w @ascend/web` | Lighthouse against the budgets of `e2e/lighthouse.budgets.json` |
| `npm run typecheck` / `lint` / `test` `-w @ascend/web` | The checks `npm run check` runs |
| `node scripts/heavy.mjs -- npm run build:mock -w @ascend/web` then `node scripts/heavy.mjs -- node apps/web/scripts/screenshots.mjs --serve` | The screenshots of `docs/screenshots/`, see [Screenshots](#screenshots) |
| `npm run icons -w @ascend/web` | Regenerates the PWA icons from the ascent mark and the tokens |

`/ui` is the living style guide (every primitive, every chart of `ui/charts` and every habit control). It
exists in development and in the mock build only.

### Mock mode

`--mode mock` replaces `fetch` for `/api/v1/*` with `src/api/mock`: an in-memory API seeded with the same
kind of demo account the server creates (90 days of habit history, life areas and wheel assessments,
goals with tasks, a vision board, followed podcasts with something half heard and a queue). Today,
Goals, Habits, Insights, Learn, the morning session and the vision board all work in it, with the rules
of `@ascend/domain`, so the numbers of one screen agree with the others. State lives in `localStorage`.
Board pictures and podcast covers are drawn from the tokens and audio is silence: nothing leaves the page.

## Structure

```
src/
  main.tsx            boot: mock (if asked), offline sync, sound unlock, providers, router, service worker
  app/                the shell and the wiring
    features.ts         THE list of features (routes, tabs and dictionaries derive from it)
    feature.ts          the contract a feature implements
    router.tsx          public routes, the shell (session required), error boundaries
    Shell.tsx           top bar, screen, tab bar / rail (with the quick-log button at its end), sheets
    sync.ts             offline queue -> query cache reconciliation
    pwa.ts              service worker registration, the first visit's cache, the update prompt
  api/                the only code that talks HTTP
    types.ts            API types, re-exported from @ascend/contracts (nothing written by hand)
    client.ts           fetch wrapper: cookie, CSRF header, Idempotency-Key, problem+json -> ApiError
    queries.ts          shared query keys and fetchers; session.ts: demo, magic link, sign out, preferences
    progress.ts         writeProgress: the one way the account's XP reaches every cache that shows it
    mock/               in-memory API for `--mode mock`, one file per feature, on the @ascend/domain rules
  features/<name>/    one folder per feature: screens, components, hooks, i18n/{en,pt-BR}.ts, index.ts
  ui/                 the design system: tokens.css, theme.css, primitives, charts/, icons/
  offline/            the write queue (queue.ts is pure; idb.ts stores it; outbox.ts is the app's instance)
  sound/              the Web Audio synth (synth.ts and library.ts are pure; engine.ts plays)
  i18n/               i18next setup, the `common` dictionaries, locales/ (one lazy chunk per extra language)
  stores/             Zustand: device preferences (persisted) and UI state
  lib/                small helpers (day, format, haptics, motion, theme)
```

Rules shared with the API (levels, day math, schedules, streaks, log resolution, the template catalog, the
icon names) come from `@ascend/domain`, consumed as TypeScript source through its `source` export condition.
Nothing in the web reimplements them: the optimistic update, the mock API and the charts all call the package.

## Adding a feature

1. Create `src/features/<name>/` with its screens and an `i18n/en.ts` + `i18n/pt-BR.ts` pair
   (the Portuguese file exports `ptBR`, typed `typeof en`, so a missing key is a compile error).
2. Export a `Feature` from `src/features/<name>/index.ts`:

   ```ts
   export const journal: Feature = {
     id: 'journal',                                   // also the i18n namespace: t('journal:title')
     dictionaries: { en },                            // pt-BR is found by its place, see below
     tab: { path: '/journal', icon: 'pen', labelKey: 'common:tabs.journal', order: 6 },   // optional
     routes: [{ path: 'journal', handle: { titleKey: 'journal:title' },
                lazy: async () => ({ Component: (await import('./JournalScreen')).JournalScreen }) }],
   };
   ```

   `routes` render inside the shell (signed in, with chrome); `standaloneRoutes` render outside it
   (public pages, full-screen flows) and guard themselves.
3. Add it to the array in `src/app/features.ts`. That is the only registration: the router, the tab bar
   and the dictionaries are derived from that list.

English is the source language and ships in the first load. Another language is not registered: its
files are found by their place (`features/*/i18n/pt-BR.ts`, gathered by `src/i18n/locales/pt-BR.ts`) and
travel as one lazy chunk, fetched before the first render on a device in that language and on a switch
of language. A test checks that both languages have the same keys and interpolation variables.

API types come from `@ascend/contracts` (`src/api/types.ts` re-exports the common ones). A feature keeps
its own query keys and hooks in its `api.ts`; `src/api/queries.ts` holds what several features share.
Anything that changes the account's XP writes the new total with `writeProgress` (`src/api/progress.ts`),
which updates the session, every cached day and marks Insights stale, so no open screen keeps the old one.

## Design-system rules

- **Tokens only.** `src/ui/tokens.css` is the single file with literal colors; every token is a
  `light-dark(<light>, <dark>)` pair and the theme is the root's `color-scheme` (`data-theme`: `dark` default,
  `light`, `system`). Tailwind's default palette, type scale and breakpoints are removed in `theme.css`, so a
  class can only name a token (`bg-glass`, `text-dim`, `border-line`, `text-xp`, `rail:`). A test fails on
  any hex or `rgb()/hsl()` literal elsewhere in `src`. (The two exceptions live outside `src`: the pre-CSS
  background in `index.html` and the manifest colors in `vite.config.ts`, both mirroring `--bg`.)
- **Text is AA everywhere.** `text-ink`, `text-dim` and `text-faint` are three steps of hierarchy that all
  reach 4.5:1 at 12 px on every surface of their theme. `text-accent`, `text-xp`, `text-danger` and
  `text-success` resolve to the `--*-text` tokens: the colour itself in the dark theme, a deeper shade
  of it in the light one, where the colour only passes as a graphic. Do not lower the opacity of
  coloured text (`text-xp/70`).
- **Accessible names contain what is on screen.** A control that shows text is named by its content,
  with `sr-only` words for what the eye gets from context ("Edit", the unit); `aria-label` is for
  controls that show no text. A chart is never wrapped in a button: that would flatten its text
  alternative (the Life Wheel puts the button over the chart instead).
- **No literal text.** Everything a user reads comes from a dictionary, always as `t('namespace:key')`.
  ESLint (`ascend/no-literal-text`) rejects text in JSX; a test checks that `pt-BR` has exactly the keys and
  interpolation variables of `en`, and that every static key used in the source exists.
- **One thing glows.** The aurora gradient is for the single luminous element of a screen (`ProgressRing`
  with `tone="aurora"`, the wheel), the active-tab marker and primary buttons. Everything else is `glass`.
- **Import from `@/ui`**, not from its files (lint-enforced). Feature-specific pieces stay in the feature.
- **Motion.** 180 ms taps, 320 ms sheets and rings, a spring for check-ins (`src/lib/motion.ts`). Use `m`
  from `motion/react-m` (the app runs `LazyMotion` strict; the animation engine loads after first paint).
  Anything beyond a fade consults `useReducedMotion()`; CSS animations are neutralized globally under
  `prefers-reduced-motion`.
- **Charts are hand-drawn SVG** (`ui/charts`): geometry lives in `math.ts` (unit-tested), every chart
  takes a text alternative (`label` / `summary`) and never encodes meaning by color alone.
- **Icons** are one sprite (`ui/icons/paths.ts`), mounted once; `<Icon name>` is a `<use>`. The names
  habits and areas store are the ones in `@ascend/domain`'s `ICON_NAMES`; unknown names fall back to `sparkles`.
- **Targets** are at least 44 px; sheets carry the primary action in their footer, above the safe area.
- **Nothing floats over a list.** The quick-log button is part of the tab bar (the foot of the rail on
  desktop), because a button floating over scrolling rows ends up on top of some row's control.

## Offline model

- **Reads**: the service worker precaches the shell and answers `GET /api/v1/*` with NetworkFirst (4 s
  timeout, then the last good copy). The API cache is cleared on sign-out and account deletion.
- **The first visit counts.** The worker claims the page that installed it (`clientsClaim`), and
  `app/pwa.ts` then asks the reads on screen again, through the worker, so a first visit that loses the
  connection before any navigation still reloads into the day. A new version is different: it waits
  (`skipWaiting` is off) until the user accepts the update prompt.
- **Writes**: a habit log never waits for the network. `useLogHabit` (1) applies the log to the cached day
  with `applyLog`, which uses the same domain rules as the server, so the ring, XP, level and streak move at
  once; (2) fires the feedback (tick, haptic, level-up); (3) puts the request in the queue.
- **The queue** (`offline/queue.ts`) stores actions in IndexedDB and sends them one at a time, in order,
  each with its own `Idempotency-Key`. A network failure or 5xx keeps the action (same key, so a replay
  after a lost response is answered from the API's record) and retries on `online`, on returning to the
  app, or after a back-off. A 4xx drops the action and tells the user. Writes that set a value are
  coalesced per scope (`habit-log:<habit>:<day>`): five taps on a stepper while offline are one request.
- **Reconciliation** (`app/sync.ts`): when the queue drains, the XP total comes from the last response
  (every queued write answers with `progress`) and Today, the habit list and Insights are refetched
  once; the server's answer replaces the optimistic one.
- **Indicator**: the top bar shows "Offline · N changes waiting" or "Saving…" whenever something is not on
  the server yet.

Task checks (`task-toggle`, coalesced per task) and the morning session (`morning-session:<day>`) use the
same queue. The morning session also saves as the user goes: each pause sends the unfinished session,
and the words on screen are kept in a device draft (`features/morning/draft.ts`) so a reload returns
to them. A new kind of write only needs a `kind` and a `scope`.

## Browser tests

`e2e/` is the Playwright suite. It tests the production build against the real API, the way a visitor
gets them, and needs only `npm run db:up` (PostgreSQL and Mailpit):

- **The stack** (`e2e/support/stack.ts`, the global setup): migrates its own database
  (`ascend_test_web`), builds the web into `e2e/.cache/dist`, starts the API from source and a local
  stand-in for the CloudFront distribution (`e2e/support/edge.ts`), both on free ports, and stops
  everything at the end. Ports 3200 and 4400 are never touched. The API runs as in AWS: it refuses
  requests without the origin secret, which the edge adds, and the edge serves the same response
  headers as `infra/lib/constructs/edge.ts`, content security policy included.
- **Projects** (`playwright.config.ts`): `phone` runs every spec at 390x844 with touch; `desktop` runs
  the ones tagged `@desktop` at 1280x800; `lighthouse` runs the budgets.
- **Fixtures** (`e2e/support/fixtures.ts`): `app` holds the gestures every spec repeats (start the demo,
  read the hero, open the profile) and `app.expectAccessible()` runs axe-core on what is on screen. A
  page watch fails any test in which the page threw or the content security policy blocked something.
- **Each test creates its own account** (a demo guest, or a member through the magic link read from
  Mailpit's HTTP API), so tests are independent and run in parallel.
- **Accessibility**: `a11y.spec.ts` walks every screen and the feature specs check their own flows; a
  serious or critical violation fails. A debt that is known and reported goes to
  `e2e/a11y.known-issues.ts` with its owner and shows up as an annotation in the report; the list is
  empty and is meant to stay that way.
- **Installability**: Lighthouse no longer has a PWA category, so `pwa.spec.ts` asserts the manifest,
  the icons, Chrome's own installability check, the service worker and an offline start.

| Spec | Covers |
|---|---|
| `today.spec.ts` | Demo on a seeded day; build, count and quit habits moving the ring, the XP and the streak; perfect day; quick log |
| `habits.spec.ts` | Create, edit, archive, restore; validation; templates; filter |
| `preferences.spec.ts` | Language and theme saved to the account and kept across reloads |
| `auth.spec.ts` | Magic link end to end, guest upgrade, bad links, sign out, delete account |
| `offline.spec.ts` | The write queue: offline check-ins sent exactly once, a lost answer retried with the same key; the first visit reloading offline |
| `goals.spec.ts` | Onboarding through the Life Wheel, a goal from a low area, tasks into Today, achieve and reopen, the XP of an assessment in an open Today |
| `insights.spec.ts` | Overview against Today, period switch, text alternatives of the charts, per-habit history |
| `morning.spec.ts` | The guided session (breathing, gratitudes, outcomes, XP once, its habit), leaving half way and finding the words again, offline, the vision board with a real upload |
| `learn.spec.ts` | Seeded listening, the player across tabs, a real minute of listening feeding the Learn habit, queue, show page, directory search |
| `pwa.spec.ts` | Manifest, service worker, offline start, edge headers and CSP, origin verification from outside |
| `a11y.spec.ts` | axe on every screen, both themes, both languages |
| `lighthouse.spec.ts` | Performance, accessibility and best-practices scores, web vitals and transfer sizes |

Publishers' hosts are never contacted: `e2e/support/media.ts` answers for podcast artwork and audio
(one pixel, silence with range support). The one test that needs the outside world is the directory
search, which goes from the API to iTunes and skips itself when the directory does not answer.

A defect found in the product is kept as a test marked `test.fail()` with the explanation next to it:
the suite stays green while the defect exists and turns red when it is fixed, which is the moment to
remove the mark. No test carries the mark today.

Reports land in `playwright-report/` and `test-results/` (traces and screenshots of failures, the
Lighthouse reports, the API log of the run).

## Sound and haptics

`src/sound` ports the idea of the original app's synth: every sound is a few notes described in code and
rendered to a buffer (in a worker), so there are no audio files. `check`, `slip`, `bell` and `levelUp`.
Nothing is created or played before the first user gesture, or while sound is off in the profile.
Haptics use `navigator.vibrate` where it exists and the iOS switch-toggle tick otherwise.

## Screenshots

`scripts/screenshots.mjs` drives the mock build and writes `docs/screenshots/`. `--only=a,b` limits
it to some of the names below; without `--serve` it expects a server at `--base` (default
`http://localhost:4400`).

| Files | What |
|---|---|
| `landing.png` | The public page |
| `today.png`, `today-full.png`, `today-checked.png` | Today on a phone (dark): the viewport, the whole page, after a check-in |
| `goals.png`, `goals-full.png`, `goals-wheel.png`, `goal-detail.png` | Goals: the tab, the whole page, the Life Wheel with the demo banner dismissed, a goal page |
| `habits.png`, `create-habit-kind.png`, `create-habit.png` | Habits and the two steps of the create sheet |
| `insights.png`, `insights-full.png` | Insights: the viewport and the whole page |
| `learn.png` | Learn |
| `quick-log.png`, `profile.png` | The two sheets of the shell |
| `vision-board.png` | The vision board |
| `morning-intro.png`, `morning-gratitude.png`, `morning-vision.png` | The morning session |
| `today-light.png`, `insights-light.png` | The light theme (phone) |
| `today-desktop.png`, `insights-desktop.png` | 1280x800, with the rail |
| `styleguide.png` | `/ui`, whole page |

`docs/screenshots/previous/` holds stills taken while the features were being built (flows, states,
other languages); they predate the current chrome and tokens and are not regenerated.

## Known limits

- The mock API is a stand-in for development and screenshots, not a second implementation: it answers
  the routes the web calls, keeps uploads only until a reload and searches its own small podcast catalog.
- A language other than English is fetched on first use; offline, before the service worker has
  finished caching the app, a switch of language keeps the current one until the connection is back.
- The 14-day strip in Habits needs `Habit.recentDays` from the API; a habit list cached by an older
  version of the app draws an empty strip until it is fetched again.
