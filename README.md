# Ascend

A mobile-first PWA for running your life on purpose: rate where you stand, set goals with a result and a
purpose, act on them every day with habits, and see what the days add up to.

**[Try the live demo][demo]**: one tap creates a private guest account seeded with 90 days of data. No
sign-up. The hosted demo is the production build of the web app talking to its in-memory API, so it runs
entirely in your browser and keeps its data there; the NestJS API and the AWS stack are not deployed yet
([why](#deployment-and-cost)).

<p align="center">
  <img src="apps/web/docs/screenshots/today.png" width="19%" alt="Today: the day ring, level, XP and streak" />
  <img src="apps/web/docs/screenshots/goals-wheel.png" width="19%" alt="Goals: the Life Wheel radar and the areas where a goal would help most" />
  <img src="apps/web/docs/screenshots/habits.png" width="19%" alt="Habits: build, quit, count, timed and weekly habits with streaks" />
  <img src="apps/web/docs/screenshots/insights.png" width="19%" alt="Insights: completion rate, perfect days and XP per day" />
  <img src="apps/web/docs/screenshots/morning-vision.png" width="19%" alt="Morning session: the three outcomes of the day over the vision board" />
</p>

| | |
|---|---|
| **Product** | Habits (five kinds), goals and tasks, Life Wheel assessments, a guided morning session, a vision board, podcasts, XP and levels. English and Brazilian Portuguese, dark and light, installable, usable offline. |
| **Stack** | TypeScript end to end. React 19 PWA, NestJS 11, PostgreSQL 17 with Row Level Security, AWS CDK (CloudFront, S3, API Gateway, ECS Fargate, RDS, SES). |
| **What to look at** | [Isolation enforced by the database and proven by test](#security), [an offline write path that is applied exactly once](#one-request-end-to-end-a-habit-check-in), [eleven recorded decisions](#decisions), [958 automated tests](#quality). |
| **Status** | The five tabs and the flows around them work end to end against the [scope](docs/01-scope.md). The web app is [live on GitHub Pages][demo] with its in-memory API; the infrastructure is synthesized and unit-tested, not yet deployed. What is missing is listed under [known gaps](#known-gaps). |

## Contents

[What it does](#what-it-does) ·
[Architecture](#architecture) ·
[Decisions](#decisions) ·
[Security](#security) ·
[Data model](#data-model) ·
[API](#api) ·
[Quality](#quality) ·
[Tech stack](#tech-stack) ·
[Repository layout](#repository-layout) ·
[Running locally](#running-locally) ·
[Deployment and cost](#deployment-and-cost) ·
[Known gaps](#known-gaps) ·
[Not there yet](#deliberately-not-there-yet) ·
[Author and licence](#author-and-licence)

## What it does

The product is one loop:

`assess (Life Wheel) -> goal (result + purpose) -> tasks and habits -> morning session -> insights -> reassess`

| Tab | What the user does there |
|---|---|
| **Today** | One list: today's habits and the goal tasks due. The day ring, level, XP and streak. Starts the morning session. |
| **Goals** | The Life Wheel (rate each life area 0 to 10); goals grouped by area, each with a measurable result, a purpose, a deadline and tasks. |
| **Habits** | Create and manage habits of five kinds (`build`, `quit`, `count`, `timed`, `weekly`), each with its own control and streak rule. Template library. |
| **Insights** | Completion rate and trend, streaks, yearly heatmap, XP per day, the wheel over time next to effort per area. Every number is computed in SQL. |
| **Learn** | Podcast search by topic, follows, queue, resume. Minutes listened feed a Learn habit by themselves. |

Outside the tabs: the landing page, sign-in by e-mail link, the guided morning session (breathing, three
gratitudes, the day's three outcomes over the vision board), the vision board, profile and settings.
The rules (streaks per kind, the XP ledger, the level curve, what a "day" is) are in
[docs/01-scope.md](docs/01-scope.md) and implemented once, in [packages/domain](packages/domain).

## Architecture

The full text is [docs/02-architecture.md](docs/02-architecture.md). Four views follow: where it runs,
how the code is divided, what every request goes through, and one write followed from the thumb to the
database.

### Runtime

```mermaid
flowchart LR
  pwa(["Browser, installed PWA<br/>service worker, IndexedDB queue"])
  ext["iTunes Search API<br/>podcast RSS feeds"]

  subgraph aws["AWS, one CloudFormation stack per stage"]
    cf["CloudFront<br/>one origin for web and API<br/>CSP, HSTS, adds X-Origin-Verify"]
    web[("S3 web<br/>private, read through OAC")]
    gw["API Gateway HTTP API<br/>throttled at 50 req/s"]
    subgraph vpc["VPC, two AZs, no NAT gateway"]
      task["ECS Fargate, one ARM64 task<br/>NestJS API"]
      rds[("RDS PostgreSQL 17<br/>isolated subnets, RLS")]
    end
    up[("S3 uploads<br/>private")]
    ses["SES<br/>sign-in links"]
    sm["Secrets Manager"]
  end

  pwa -- HTTPS --> cf
  cf -- "static files" --> web
  cf -- "/api/*, never cached" --> gw
  gw -- "VPC link, port 3200 only" --> task
  task -- "TLS, as ascend_app" --> rds
  task -- "signs URLs" --> up
  pwa -. "presigned PUT and GET" .-> up
  task --> ses
  task -- "guarded outbound fetch" --> ext
  sm -. "runtime password only" .-> task
```

- Web and API share one origin, so there is no CORS and the session cookie is first-party.
- The task sits in a public subnet behind a security group that only admits the VPC link; RDS only
  admits the task. Leaving the NAT gateway out saves more than the rest of the stack costs
  ([ADR 1](docs/adr/0001-fargate-and-rds.md), [cost](#deployment-and-cost)).
- Locally the same code runs against Docker Compose: PostgreSQL 17, Mailpit instead of SES, and a
  local-disk driver behind the same [`StoragePort`](apps/api/src/modules/storage/storage.port.ts) as S3.
- The stack is code in [infra/lib](infra/lib), one construct per box above; the detailed diagram and the
  table of which task receives which secret are in [infra/README.md](infra/README.md).

### Repository and module boundaries

```mermaid
flowchart TB
  subgraph web["apps/web, React PWA"]
    features["features/<br/>today, goals, habits, insights,<br/>learn, morning, vision, auth"]
    offline["offline/<br/>write queue on IndexedDB"]
    client["api/<br/>the only code that talks HTTP"]
    ui["ui/<br/>tokens, primitives, SVG charts"]
  end

  subgraph packages["packages"]
    contracts["contracts<br/>OpenAPI document and generated types"]
    domain["domain<br/>pure rules with unit tests"]
  end

  subgraph api["apps/api, NestJS"]
    pipeline["pipeline/<br/>guards, interceptors, error filter"]
    subgraph modules["modules/, each controller -> service -> sql"]
      owners["table owners<br/>auth, life, goals, habits,<br/>morning, vision, learn"]
      xp["xp<br/>the ledger"]
      readmodels["read models<br/>today, insights"]
      ports["ports<br/>mail, storage"]
    end
    db["database/<br/>Db, SQL migrations, unscoped-tables.ts"]
  end

  infra["infra, AWS CDK"]

  features --> ui
  features --> offline
  features --> client
  offline --> client
  client -. "types" .-> contracts
  features -- "same rules as the server" --> domain
  owners --> domain
  api -. "npm run api:sync generates" .-> contracts
  pipeline --> db
  owners -- "XpService.award" --> xp
  readmodels -. "read only" .-> owners
  owners --> ports
  modules --> db
  infra -. "deploys" .-> api
  infra -. "publishes" .-> web
```

The rules that keep it this way, each enforced by something other than discipline:

| Rule | Enforced by |
|---|---|
| A module only queries its own tables. `today` and `insights` are read models and may read others; the demo seeder writes others' tables in bulk. Cross-module writes go through the owner's exported service. | Module READMEs state what each owns ([habits](apps/api/src/modules/habits/README.md), [xp](apps/api/src/modules/xp/README.md), [today](apps/api/src/modules/today/README.md), [all modules](apps/api/src/modules)) |
| The web never hand-writes a type the API exports. | [`apps/web/src/api/types.ts`](apps/web/src/api/types.ts) only re-exports [`@ascend/contracts`](packages/contracts), generated from the API's code by [`scripts/api-sync.mjs`](scripts/api-sync.mjs) |
| A rule both sides need (streaks, schedules, levels, day math) is written once. | [`packages/domain`](packages/domain): no dependencies, no I/O; the API, the optimistic update and the mock API all call it |
| A web feature is one folder and one registration. | [`apps/web/src/app/features.ts`](apps/web/src/app/features.ts): the router, the tab bar and the dictionaries derive from that list |
| No literal UI text and no literal colours in components. | An ESLint rule and tests ([`tokens.test.ts`](apps/web/src/ui/tokens.test.ts), [`apps/web/eslint.config.js`](apps/web/eslint.config.js)) |
| Every user-owned table has Row Level Security. | [`rls-coverage.e2e-spec.ts`](apps/api/test/rls-coverage.e2e-spec.ts) fails on a table that has neither a policy nor an entry in [`unscoped-tables.ts`](apps/api/src/database/unscoped-tables.ts) |

### Request pipeline

Mounted in [`app.setup.ts`](apps/api/src/app.setup.ts) and registered in
[`app.module.ts`](apps/api/src/app.module.ts), in the order a request crosses it. Every answer carries an
`X-Request-Id` ([`request-id.ts`](apps/api/src/pipeline/request-id.ts)), the id in the log lines.

1. **Origin verification** ([`origin.middleware.ts`](apps/api/src/pipeline/origin.middleware.ts)): in
   AWS, a request without the secret header CloudFront adds is refused before its body is parsed,
   unknown paths and Swagger included.
2. **Rate limit** ([`throttling.ts`](apps/api/src/pipeline/throttling.ts)): a ceiling per client address,
   stricter limits for demo creation and sign-in links.
3. **Session** ([`session.guard.ts`](apps/api/src/pipeline/session.guard.ts)): mutations must carry
   `X-Requested-With: ascend`; the `ascend_sid` cookie is hashed and looked up.
4. **Transaction** ([`transaction.interceptor.ts`](apps/api/src/pipeline/transaction.interceptor.ts)):
   one transaction per request on the runtime role, starting with
   `SELECT set_config('app.user_id', $1, true)`. It lives in `AsyncLocalStorage`, and
   [`Db.query`](apps/api/src/database/db.service.ts) refuses to run outside it.
5. **Idempotency** ([`idempotency.interceptor.ts`](apps/api/src/pipeline/idempotency.interceptor.ts)):
   a mutation with `Idempotency-Key` runs once per (user, key); the key is claimed by an `INSERT` inside
   the same transaction as the effects.
6. **Validation** ([`validation.pipe.ts`](apps/api/src/pipeline/validation.pipe.ts)): DTOs with
   `class-validator`, unknown properties rejected.
7. **Handler**: `controller -> service -> sql`, raw SQL with bound parameters. The owner of a new row
   comes from the database (`app.current_user_id()`), never from the request.
8. **Errors** ([`problem.filter.ts`](apps/api/src/pipeline/problem.filter.ts)): everything leaves as
   `application/problem+json` with a stable `code`, which the web translates.

### One request end to end: a habit check-in

A tap on a habit, with the phone offline, is the path that uses most of the design.

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant H as useLogHabit
  participant C as Query cache
  participant Q as Outbox (IndexedDB)
  participant A as API pipeline
  participant S as HabitLogsService
  participant P as PostgreSQL (RLS)

  U->>H: taps done while offline
  H->>C: applyLog: ring, XP, level and streak move at once
  H->>Q: enqueue PUT /habits/{id}/logs/{day} with a new Idempotency-Key
  Note over Q: stored in IndexedDB, survives a reload,<br/>taps on the same habit and day are coalesced
  Q-->>A: back online: sent in order, one at a time
  A->>P: BEGIN, set_config('app.user_id', user, true)
  A->>P: INSERT INTO idempotency_keys ... ON CONFLICT DO NOTHING
  A->>S: put(habit, day, input)
  S->>P: SELECT habit FOR UPDATE, upsert habit_logs
  S->>P: XpService.award: INSERT INTO xp_events ... ON CONFLICT DO NOTHING
  S->>P: reconcile the perfect-day bonus, read streak and total
  A->>P: store the answer beside the key, COMMIT
  A-->>Q: 200 HabitDay
  Q->>C: queue drained: server progress replaces the optimistic one
  Note over Q,A: if the answer is lost, the same key is sent again<br/>and the stored answer comes back (Idempotency-Replayed: true)
```

| Step | Where | Why it is built this way |
|---|---|---|
| Optimistic update | [`useLogHabit.ts`](apps/web/src/features/habits/useLogHabit.ts), [`optimistic.ts`](apps/web/src/features/habits/optimistic.ts) | `applyLog` calls the same [`@ascend/domain`](packages/domain/src/habits.ts) functions the server uses, so the screen predicts the server instead of approximating it |
| Durable queue | [`queue.ts`](apps/web/src/offline/queue.ts), [`idb.ts`](apps/web/src/offline/idb.ts), [`outbox.ts`](apps/web/src/offline/outbox.ts) | The queue is pure (storage and transport injected), sends in order, keeps an action on a network error or 5xx and drops it on a 4xx. A log sets the state of a day, so five taps offline are one request |
| Idempotency key | [`client.ts`](apps/web/src/api/client.ts), [`idempotency.interceptor.ts`](apps/api/src/pipeline/idempotency.interceptor.ts) | The claim is an `INSERT` in the request's transaction: a concurrent duplicate blocks on the row and then reads the stored answer; a failed request leaves no claim ([ADR 10](docs/adr/0010-idempotency-claim-in-transaction.md)) |
| Transaction with the user set | [`db.service.ts`](apps/api/src/database/db.service.ts) | Every statement of the request sees the same user and commits or rolls back together |
| Row Level Security | [`0001_foundation.sql`](apps/api/src/database/migrations/0001_foundation.sql), [`0006_habits.sql`](apps/api/src/database/migrations/0006_habits.sql) | The service has no `WHERE user_id = ...`: a habit of another user is simply not found, and `user_id` of the new row is `app.current_user_id()` |
| XP event | [`xp.service.ts`](apps/api/src/modules/xp/xp.service.ts), [`0007_progress.sql`](apps/api/src/database/migrations/0007_progress.sql) | XP is a ledger row unique per `(user, source_type, source_id, day)`. Checking twice awards once, unchecking deletes the row, the total is a sum ([ADR 5](docs/adr/0005-xp-ledger.md)) |
| Reconciliation | [`sync.ts`](apps/web/src/app/sync.ts) | When the queue drains, the server's answer replaces the optimistic state and Today is refetched once |

Proved by [`apps/web/e2e/offline.spec.ts`](apps/web/e2e/offline.spec.ts) in a real browser (offline
check-ins sent exactly once, a lost answer retried with the same key),
[`apps/api/test/idempotency.e2e-spec.ts`](apps/api/test/idempotency.e2e-spec.ts) (replay, reuse,
concurrency) and [`apps/web/src/offline/queue.test.ts`](apps/web/src/offline/queue.test.ts).

## Decisions

Each one is an ADR with its context, the alternatives and what it costs.

| # | Decision | Why |
|---|---|---|
| [1](docs/adr/0001-fargate-and-rds.md) | Fargate and RDS instead of Lambda and Aurora auto-pause | A demo link must answer at once; no cold database |
| [2](docs/adr/0002-row-level-security.md) | Row Level Security per user with a non-owner runtime role | Isolation enforced by the database, provable by test |
| [3](docs/adr/0003-opaque-session-cookie.md) | Opaque session cookie instead of JWT | Revocable, nothing to leak from storage, the simplest correct option |
| [4](docs/adr/0004-guest-demo-accounts.md) | Guest demo accounts instead of a shared demo user | Visitors cannot see or damage each other's data, and the demo runs the real code path |
| [5](docs/adr/0005-xp-ledger.md) | XP as an append-only ledger | Undo and replays stay consistent; totals are a query |
| [6](docs/adr/0006-hand-written-svg-charts.md) | Charts in hand-written SVG | Bundle budget and full control of motion |
| [7](docs/adr/0007-itunes-search-and-rss.md) | iTunes Search and RSS for podcasts | Public, keyless, no scraping; audio is never proxied |
| [8](docs/adr/0008-npm-workspaces.md) | npm workspaces, no build orchestrator | The repository is small; fewer moving parts |
| [9](docs/adr/0009-composite-foreign-keys.md) | Composite foreign keys `(user_id, id)` between user-owned tables | A foreign key check bypasses RLS; a row must not point at another user's row |
| [10](docs/adr/0010-idempotency-claim-in-transaction.md) | Idempotency keys claimed inside the request transaction | Effects and stored answer commit together; concurrent duplicates run once |
| [11](docs/adr/0011-weekly-habits-outside-the-day.md) | Weekly habits are judged by the week, outside the day ring | Missing Monday must not spoil Monday when the promise is per week |

## Security

The threat model, every control and the gaps are in [docs/security.md](docs/security.md). The summary,
with the test that proves each line:

| Control | How it works | Proven by |
|---|---|---|
| **Row Level Security** | Every table with a `user_id` has `FORCE ROW LEVEL SECURITY` and one policy, `user_id = app.current_user_id()`, for `USING` and `WITH CHECK` ([`0001_foundation.sql`](apps/api/src/database/migrations/0001_foundation.sql)). Migrations run as `ascend_owner`; the API connects as `ascend_app`, which owns nothing and has no `BYPASSRLS`. Foreign keys between user-owned tables are composite, because a foreign key check bypasses RLS. | [`rls-coverage.e2e-spec.ts`](apps/api/test/rls-coverage.e2e-spec.ts): every table is protected or listed with a reason, a new table without a policy is detected, the runtime role owns nothing. [`isolation.e2e-spec.ts`](apps/api/test/isolation.e2e-spec.ts): through the API, user A gets 404 on B's rows; through SQL as the runtime role, A sees, updates and deletes nothing of B, cannot insert in B's name, cannot point a row at one of B's. [`infra/test/database.test.ts`](infra/test/database.test.ts): the deployed API task never receives the owner password. |
| **Sessions** | Opaque 256-bit token in an `HttpOnly; Secure; SameSite=Lax` cookie; only its SHA-256 is stored, so a database dump signs nobody in. Sign-out, account deletion and guest expiry revoke at once. | [`auth.e2e-spec.ts`](apps/api/test/auth.e2e-spec.ts), [`hardening.e2e-spec.ts`](apps/api/test/hardening.e2e-spec.ts), in a browser [`apps/web/e2e/auth.spec.ts`](apps/web/e2e/auth.spec.ts) |
| **CSRF** | Every mutation must carry `X-Requested-With: ascend`. A cross-site form cannot add a header, and a cross-origin `fetch` needs a preflight the API never answers (no CORS configuration exists). `SameSite=Lax` is the second layer. | [`auth.e2e-spec.ts`](apps/api/test/auth.e2e-spec.ts) ("requires the X-Requested-With header on mutations") |
| **Magic link** | 256-bit token stored hashed, 15 minutes, single use decided by one `UPDATE ... WHERE consumed_at IS NULL`. It travels in the URL fragment and is spent by a POST, so a mail scanner cannot burn it. The answer is the same for a known and an unknown address. | [`auth.e2e-spec.ts`](apps/api/test/auth.e2e-spec.ts) ("magic link"), through a real inbox in [`apps/web/e2e/auth.spec.ts`](apps/web/e2e/auth.spec.ts) |
| **Uploads** | The browser uploads straight to private storage with a URL signed for one key, one content type and one size. On confirm the API reads the first bytes and checks they are the declared image (PNG, JPEG or WebP, 5 MB). Images are served only through short-lived signed URLs. | [`vision.e2e-spec.ts`](apps/api/test/vision.e2e-spec.ts), [`storage.spec.ts`](apps/api/src/modules/storage/storage.spec.ts), [`image-probe.spec.ts`](apps/api/src/modules/vision/image-probe.spec.ts), [`infra/test/storage.test.ts`](infra/test/storage.test.ts) |
| **SSRF guard** | Podcast feed URLs are untrusted. The reader resolves the name itself, refuses loopback, private and link-local addresses (the metadata service included), re-checks on every redirect, and limits time, size and redirects. | [`address-guard.spec.ts`](apps/api/src/modules/learn/outbound/address-guard.spec.ts), [`node-outbound-http.spec.ts`](apps/api/src/modules/learn/outbound/node-outbound-http.spec.ts), [`learn-catalog.e2e-spec.ts`](apps/api/test/learn-catalog.e2e-spec.ts) |
| **Origin verification** | CloudFront adds `X-Origin-Verify` with a per-stage secret and the API refuses anything else (constant-time comparison), so the origin cannot be used around the CDN and `X-Forwarded-For` cannot be forged to escape rate limits. | [`pipeline.e2e-spec.ts`](apps/api/test/pipeline.e2e-spec.ts), [`hardening.e2e-spec.ts`](apps/api/test/hardening.e2e-spec.ts), [`apps/web/e2e/pwa.spec.ts`](apps/web/e2e/pwa.spec.ts) ("the API cannot be reached around the edge"), [`infra/test/edge.test.ts`](infra/test/edge.test.ts) |
| **Rate limits** | Per client address, trusting exactly `TRUST_PROXY_HOPS` proxies; API Gateway throttles the stage as well. | [`rate-limit.e2e-spec.ts`](apps/api/test/rate-limit.e2e-spec.ts), [`hardening.e2e-spec.ts`](apps/api/test/hardening.e2e-spec.ts), [`infra/test/service.test.ts`](infra/test/service.test.ts) |
| **Headers and CSP** | Helmet on the API; at the edge HSTS, `frame-ancestors 'none'` and a CSP without `unsafe-inline` for scripts. The browser suite runs under the same policy and fails on any violation. | [`hardening.e2e-spec.ts`](apps/api/test/hardening.e2e-spec.ts), [`apps/web/e2e/support/fixtures.ts`](apps/web/e2e/support/fixtures.ts), [`apps/web/e2e/support/edge.ts`](apps/web/e2e/support/edge.ts), [`infra/test/edge.test.ts`](infra/test/edge.test.ts) |

## Data model

PostgreSQL 17, 23 tables in eleven SQL [migrations](apps/api/src/database/migrations): 16 are user-owned
and under RLS, 7 are shared or identity tables listed with their reason in
[`unscoped-tables.ts`](apps/api/src/database/unscoped-tables.ts). Columns, indexes and roles are in
[docs/03-data-model.md](docs/03-data-model.md).

```mermaid
erDiagram
  users ||--o{ sessions : "signs in with"
  users ||--o{ life_areas : owns
  users ||--o{ xp_events : earns
  users ||--o{ morning_sessions : "one per day"
  life_areas ||--o{ wheel_scores : "scored 0-10"
  wheel_assessments ||--|{ wheel_scores : has
  life_areas |o--o{ goals : groups
  goals ||--o{ goal_tasks : has
  goals |o--o{ habits : "supported by"
  life_areas |o--o{ habits : groups
  habits ||--o{ habit_logs : "one per day"
  files ||--o{ vision_items : shows
  goals |o--o{ vision_items : pictures
  podcast_shows ||--o{ podcast_episodes : publishes
  podcast_shows ||--o{ podcast_follows : "followed in"
  podcast_episodes ||--o{ listening_progress : "resumed from"
  podcast_episodes ||--o{ queue_items : "queued in"
```

| Group | Tables | RLS | Migration |
|---|---|---|---|
| Identity | `users`, `sessions`, `login_tokens` | no: read before a user is known, touched only by the auth module | [0002](apps/api/src/database/migrations/0002_identity.sql) |
| Life Wheel | `life_areas`, `wheel_assessments`, `wheel_scores` | yes | [0003](apps/api/src/database/migrations/0003_life_wheel.sql) |
| Goals | `goals`, `goal_tasks` | yes | [0005](apps/api/src/database/migrations/0005_goals.sql) |
| Habits | `habits`, `habit_logs`; `habit_templates` (shared catalog) | yes; catalog no | [0006](apps/api/src/database/migrations/0006_habits.sql) |
| Progress | `xp_events` (the ledger), `morning_sessions` | yes | [0007](apps/api/src/database/migrations/0007_progress.sql) |
| Files and vision board | `files`, `vision_items` | yes | [0004](apps/api/src/database/migrations/0004_files.sql), [0008](apps/api/src/database/migrations/0008_vision.sql) |
| Learn | `podcast_follows`, `listening_progress`, `queue_items`, `listening_days`; `podcast_shows`, `podcast_episodes` (shared cache) | yes; cache no | [0009](apps/api/src/database/migrations/0009_learn.sql), [0011](apps/api/src/database/migrations/0011_learn_follower_count.sql) |
| Plumbing | `idempotency_keys`; `schema_migrations` | yes; no | [0010](apps/api/src/database/migrations/0010_plumbing.sql) |

A new user-owned table gets its isolation from one call, `SELECT app.enable_user_rls('<table>')`, and a
guest purge is a single `DELETE FROM users` that cascades.

## API

Base path `/api/v1`, JSON, cookie session. 59 operations on 47 paths. The contract is generated from the
code: [`packages/contracts/openapi.json`](packages/contracts/openapi.json) and the
[TypeScript types](packages/contracts/src/generated) the web compiles against. The prose version, with
shapes and error codes, is [docs/04-api.md](docs/04-api.md); Swagger UI is served at `/api/docs`.

| Group | Routes | Operations | Module |
|---|---|---|---|
| Auth and profile | `/auth/demo`, `/auth/magic-link`, `/auth/magic-link/consume`, `/auth/logout`, `/me` | 7 | [auth](apps/api/src/modules/auth/README.md) |
| Habits | `/habits`, `/habits/{id}/logs/{day}`, `/habit-templates` | 7 | [habits](apps/api/src/modules/habits/README.md) |
| Today | `/today` | 1 | [today](apps/api/src/modules/today/README.md) |
| Life Wheel | `/life-areas`, `/wheel-assessments/{day}` | 7 | [life](apps/api/src/modules/life/README.md) |
| Goals and tasks | `/goals`, `/goals/{id}/tasks`, `/tasks/{id}` | 12 | [goals](apps/api/src/modules/goals/README.md) |
| Insights | `/insights/overview`, `/insights/heatmap`, `/insights/wheel`, `/insights/goals`, `/insights/habits/{id}` | 5 | [insights](apps/api/src/modules/insights/README.md) |
| Morning session | `/morning-sessions/{day}` | 2 | [morning](apps/api/src/modules/morning/README.md) |
| Files and vision board | `/files/upload-slots`, `/files/{id}/confirm`, `/vision-items` | 7 | [vision](apps/api/src/modules/vision/README.md), [storage](apps/api/src/modules/storage/README.md) |
| Learn | `/podcasts/genres`, `/podcasts/search`, `/podcasts/shows/{id}`, `/podcasts/follows`, `/podcasts/queue`, `/podcasts/progress/{episodeId}`, `/podcasts/continue` | 10 | [learn](apps/api/src/modules/learn/README.md) |
| Ops | `/health` | 1 | [health](apps/api/src/modules/health/README.md) |

Conventions: mutations require `X-Requested-With: ascend` and accept `Idempotency-Key`; errors are
`application/problem+json` with a stable `code`; a day is an ISO date in the user's time zone, writable
from seven days back to tomorrow.

## Quality

Counts below were taken by running each suite on 30 November 2026; the commands reproduce them.

| Layer | What it covers | Tests | Command |
|---|---|---|---|
| Domain rules | Streaks for the five kinds, schedules, levels, day and ISO-week math, wheel and goal rules ([`packages/domain/src`](packages/domain/src), Vitest) | 91 in 7 files | `npm run test -w @ascend/domain` |
| API unit | Pure helpers: image probe, address guard, signing, cursors, config ([`apps/api/src`](apps/api/src), Jest) | 191 in 17 suites | `npm run test -w @ascend/api` |
| Web unit | The queue, optimistic updates, chart geometry, dictionaries, token and text rules ([`apps/web/src`](apps/web/src), Vitest and Testing Library) | 201 in 26 files | `npm run test -w @ascend/web` |
| Infrastructure | CDK assertions on both stages: network chain, who gets which secret, edge policies ([`infra/test`](infra/test)) | 148 in 7 files | `npm run test -w @ascend/infra` |
| API e2e | Every route against a real PostgreSQL 17 as the runtime role: happy path, validation, isolation between two users ([`apps/api/test`](apps/api/test), Jest and supertest) | 251 in 20 suites | `npm run e2e:api` |
| Browser e2e | The production build behind a local stand-in for CloudFront, against the real API, origin secret and CSP on ([`apps/web/e2e`](apps/web/e2e), Playwright) | 58 at 390x844 with touch, 16 at 1280x800 | `npm run e2e:web` |
| Lighthouse | Landing (cold) and Today (returning), mobile emulation, slow 4G, 4x CPU, against [`lighthouse.budgets.json`](apps/web/e2e/lighthouse.budgets.json) | 2 pages | `npm run lighthouse -w @ascend/web` |

- **Accessibility**: [`a11y.spec.ts`](apps/web/e2e/a11y.spec.ts) runs axe-core on every screen in both
  themes and both languages, and each feature spec checks its own flows; a serious or critical violation
  fails. The debts that are known are listed with their cause in
  [`a11y.known-issues.ts`](apps/web/e2e/a11y.known-issues.ts) (mostly the contrast of the faintest text
  token at 12 px) and are reported, not hidden.
- **Lighthouse budgets**: performance 0.90, accessibility 0.90, best practices 0.95, LCP 3.0 s, TBT
  300 ms, CLS 0.1. The last local run measured 0.96 / 0.96 / 0.96 with an LCP of 2.8 s on the landing
  page and 1.00 / 0.96 / 1.00 on Today.
- **Bundle budget**: the initial JavaScript is 176 KB gzip against a 200 KB budget, checked by
  [`bundle-size.mjs`](apps/web/scripts/bundle-size.mjs). Each tab is a lazy route and the charts are
  hand-written SVG ([ADR 6](docs/adr/0006-hand-written-svg-charts.md)).
- **Installability and offline**: [`pwa.spec.ts`](apps/web/e2e/pwa.spec.ts) asserts the manifest, the
  icons, the service worker and an offline start.
- **Defects are kept as tests**: a defect found in the product stays in the suite as `test.fail()` with
  its explanation, so it turns red the day it is fixed. Three exist today ([known gaps](#known-gaps)).
- **CI** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)): five jobs on every pull request and every
  push to `main`: typecheck, lint and unit tests; API e2e with a PostgreSQL service; web build and bundle
  budget; browser e2e with accessibility and Lighthouse; `cdk synth` of both stages without AWS
  credentials.

## Tech stack

| Layer | Choice |
|---|---|
| Language and tooling | TypeScript 5.9 (strict), Node 24, npm workspaces, ESLint, Prettier |
| Web | React 19, Vite 8, React Router 7 (lazy route per tab), TanStack Query 5, Zustand 5, Tailwind 4 on CSS-variable tokens, `motion`, react-i18next (`en`, `pt-BR`) |
| PWA and offline | vite-plugin-pwa (Workbox), IndexedDB write queue, Web Audio synth (no audio files) |
| API | NestJS 11, `class-validator`, `@nestjs/swagger`, `@nestjs/throttler`, `@nestjs/schedule`, helmet |
| Data | PostgreSQL 17 with Row Level Security, raw SQL with bound parameters, TypeORM for the pool and transactions, plain SQL migrations |
| Contract | OpenAPI generated from the code, types by `openapi-typescript` |
| Infrastructure | AWS CDK 2: CloudFront, S3, API Gateway HTTP API, ECS Fargate (ARM64), RDS, SES, Secrets Manager, CloudWatch alarms; GitHub OIDC for deploys |
| Tests | Vitest, Jest and supertest, Testing Library, Playwright, axe-core, Lighthouse |

## Repository layout

```
apps/
  api/                 NestJS API
    src/pipeline/        guards, interceptors and the error filter, in request order
    src/database/        Db service, SQL migrations, the list of tables without RLS
    src/modules/         one module per feature, each with a README (routes, error codes, decisions)
    test/                e2e against a real PostgreSQL
  web/                 React PWA
    src/app/             shell, router, the feature registry, offline sync
    src/api/             the only code that talks HTTP; an in-memory mock API for development
    src/features/        one folder per feature: screens, hooks, en and pt-BR dictionaries
    src/ui/              design system: tokens, primitives, hand-written SVG charts
    src/offline/         the write queue (pure core, IndexedDB store)
    src/sound/           Web Audio synth
    e2e/                 Playwright suite, accessibility, Lighthouse budgets
packages/
  contracts/           OpenAPI document and generated types (never edited by hand)
  domain/              pure rules shared by API and web, with unit tests
infra/                 AWS CDK app: one stack per stage, constructs, tests, deploy scripts
docs/                  scope, architecture, data model, API, UI guide, delivery, security, ADRs
scripts/               api-sync (regenerates the contract), heavy (gate for heavy commands on a shared machine)
.github/workflows/     ci.yml, deploy.yml
```

Deeper reading: [apps/api/README.md](apps/api/README.md), [apps/web/README.md](apps/web/README.md),
[infra/README.md](infra/README.md), [docs/05-ui.md](docs/05-ui.md) for the design system,
[docs/06-delivery.md](docs/06-delivery.md) for the slices and the quality bar.

## Running locally

Needs Node 24 and Docker.

```bash
cp .env.example .env
npm install
npm run db:up                         # PostgreSQL 17 on 5450, Mailpit on 1045 (inbox at http://localhost:8045)
npm run migrate                       # creates the two roles and the databases, applies the SQL migrations
npm run api                           # http://localhost:3200, Swagger at /api/docs
npm run web                           # http://localhost:4400, proxies /api to the API
```

Open http://localhost:4400 and tap **Try the demo**. Sign-in links arrive in Mailpit.

Without Docker or a database, the web runs against an in-memory API built on the same domain rules:

```bash
npm run dev:mock -w @ascend/web
```

| Command | What it does |
|---|---|
| `npm run check` | Typecheck, lint and unit tests of every workspace |
| `npm run e2e:api` | API e2e against the `ascend_test` database |
| `npm run e2e:web` | Browser e2e; boots its own stack on free ports and its own database |
| `npm run api:sync` | Regenerates `packages/contracts` from the API's code; needs no server or database |
| `npm run synth -w @ascend/infra` | Synthesizes both stages; needs no AWS credentials |

## Deployment and cost

**The hosted demo** is built and published by [`.github/workflows/demo.yml`](.github/workflows/demo.yml) on
every change to the web app: `vite build --mode mock` with `ASCEND_BASE=/ascend/`, served by GitHub Pages.
The base path reaches everything that names an address of the app (router basename, manifest scope and
start URL, the service worker's offline fallback), so the same code runs at `/` behind CloudFront. It costs
nothing and cannot go stale, which is why it is the public link while the stack below is not deployed.

**The full stack** is one CloudFormation stack per stage (`Ascend-dev`, `Ascend-prod`), defined in [infra](infra) and deployed by
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) through GitHub OIDC, with no stored AWS
keys: deploy the stack, run the migrations as a one-off task, publish the web and invalidate CloudFront.
The first deploy by hand, the optional settings (own domain, SES identity, alarm e-mail) and the tear-down
are in [infra/README.md](infra/README.md).

**Cost: about USD 28 per month for one stage. This is an estimate, not a quote**: on-demand list prices in
`us-east-1`, light traffic, free tier ignored. The arithmetic per line is in
[infra/README.md](infra/README.md#cost).

| Item | USD / month |
|---|---|
| RDS `db.t4g.micro` and 20 GB gp3 | 13.98 |
| Fargate, ARM64, 0.25 vCPU and 0.5 GB | 7.21 |
| Public IPv4 address of the task | 3.65 |
| Secrets Manager, 5 secrets | 2.00 |
| Everything else (Cloud Map zone, API Gateway, logs, alarms, ECR, S3; CloudFront within its free allowance) | 1.27 |
| **Total** | **about 28** |

A NAT gateway would add about USD 33 on its own, which is why the task runs in a public subnet behind a
security group that admits only the VPC link.

## Known gaps

Stated here so a reviewer does not have to find them:

- **The full stack is not deployed yet.** The [live demo][demo] is the web app against its in-memory API;
  the stack synthesizes and its 148 tests pass, but it has never run in an AWS account. [infra/README.md](infra/README.md#things-to-verify-on-the-first-real-deploy) lists what to
  verify on the first deploy, starting with the number of proxy hops trusted for the client address.
- **Three known defects**, each kept as an expected-failure test with its explanation: the XP of a wheel
  assessment reaches an already open Today only after a reload
  ([`goals.spec.ts`](apps/web/e2e/goals.spec.ts)); leaving the morning session half way loses what was
  typed ([`morning.spec.ts`](apps/web/e2e/morning.spec.ts)); the very first visit is not yet readable
  offline, because the service worker does not claim the page that installed it
  ([`offline.spec.ts`](apps/web/e2e/offline.spec.ts)).
- **Data export**, named among the profile settings in the scope, is not built; deleting the account is.
- **Accessibility debts** listed in [`a11y.known-issues.ts`](apps/web/e2e/a11y.known-issues.ts).
- **Security gaps** listed at the end of [docs/security.md](docs/security.md#known-gaps): Swagger is
  served in production, and the SES driver has only been tested against a stand-in.

## Deliberately not there yet

Left out on purpose; the data model must allow them later ([docs/01-scope.md](docs/01-scope.md)):
daily journal, SOS urge mode, stakes ledger, push notifications, AI summaries, social features.

### Inspired by

Wheel-of-life assessments, outcome-and-purpose planning, and morning priming rituals from the coaching
tradition. The implementations and names here are our own; no coaching brand is used in the product.

## Author and licence

Rafael Araujo, full stack engineer with production experience in fintech and healthcare SaaS
(TypeScript, NestJS, React, PostgreSQL with Row Level Security, AWS CDK).
GitHub: [rafaelmoreira18](https://github.com/rafaelmoreira18).

Released under the [MIT licence](LICENSE).

<!-- The one place to set the live URL: the GitHub Pages demo until the stack is deployed (its SiteUrl output). -->
[demo]: https://rafaelmoreira18.github.io/ascend/
