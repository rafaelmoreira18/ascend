# Architecture

## Repository

npm workspaces, Node 24, TypeScript everywhere, ESM in the web, CommonJS in the API (NestJS default).

```
apps/api        NestJS 11 + TypeORM (migrations in SQL, queries mostly raw SQL) + PostgreSQL 17
apps/web        React 19 + Vite + Tailwind 4 + TanStack Query + React Router 7, PWA (vite-plugin-pwa)
packages/contracts   OpenAPI document exported by the API + types generated with openapi-typescript
packages/domain      Pure rules shared by API and web (levels, streaks, schedule, day math), with unit tests
infra           AWS CDK (TypeScript)
docs            This folder
scripts         Repo tooling (heavy.mjs lock, api-sync)
```

Module boundaries in the API: one Nest module per feature (`auth`, `habits`, `today`, `life`, `goals`,
`insights`, `morning`, `vision`, `learn`), each with `controller -> service -> sql`, plus the modules
features build on: `xp` (the ledger), `storage` and `mail` (ports with a local and an AWS driver), `demo`
(the seeder of guest accounts) and `health`. A module never queries another module's tables directly
except `insights` and `today`, which are read models, and the `demo` steps, which write in bulk.
Cross-module writes go through the other module's exported service (for example `XpService.award`).

## Runtime

```
Browser (PWA) ── CloudFront ──┬── S3 (static web, immutable assets)
                              └── /api/*  ── API Gateway HTTP API ── VPC link ── ECS Fargate (1 task, NestJS)
                                                                                     │
                                                              RDS PostgreSQL (private subnets) ── S3 (uploads)
```

- One origin for web and API (`/api/*` behind CloudFront): no CORS, cookies are first-party.
- The Fargate task runs in a public subnet with a public IP (no NAT gateway); its security group only admits
  the VPC link. RDS only admits the task. Outbound internet is needed for podcast feeds and SES.
- Scheduled work (`@nestjs/schedule`, single task): purge expired guests and sweep the uploads of deleted
  accounts hourly, refresh followed feeds.
- Local development replaces AWS with Docker Compose (PostgreSQL 17 on 5450, Mailpit on 1045/8045) and a
  local-disk storage driver behind the same `StoragePort` as S3.

Ports in dev: API 3200, web 4400 (Vite proxies `/api` to the API).

## Request pipeline (API)

In the order a request crosses it (`apps/api/src/app.setup.ts` for the middleware, `app.module.ts` for the
rest; the API README has the detail of each step):

0. Middleware: security headers (helmet), the request id (`X-Request-Id`, reused from the edge when it
   sent one), then origin verification (see Security) before anything of the request is parsed, then
   `Cache-Control: no-store` and the cookie parser.
1. `ThrottlerGuard`: the rate limits per client address.
2. `SessionGuard` requires `X-Requested-With: ascend` on mutations, reads the `ascend_sid` cookie, loads
   the session (hash lookup) and rejects expired ones; a session in use is extended at most once a day.
3. `TransactionInterceptor` opens one transaction per request on the runtime role and runs
   `SELECT set_config('app.user_id', $1, true)`. Every query of the request uses that `EntityManager`
   (kept in `AsyncLocalStorage`). Public routes (`@Public()`) run without a user and may only touch the
   tables that have no RLS.
4. `IdempotencyInterceptor`: mutations that carry `Idempotency-Key` are executed once per `(user, key)`; a
   replay returns the stored response. The PWA offline queue relies on it.
5. Validation: DTOs with `class-validator`, unknown properties rejected.
6. `ProblemFilter`: errors leave as `application/problem+json` with a stable `code`; the web translates by
   code. Unexpected failures are logged as errors with the request id, expected upstream failures as
   warnings.

## Security

The threat model and the test behind each control below are in [security.md](security.md).

- **Row Level Security** on every table that has `user_id`: `USING (user_id = app.current_user_id())`
  and the same `WITH CHECK`, `FORCE ROW LEVEL SECURITY`. Migrations run as `ascend_owner`; the API connects as
  `ascend_app`, which owns nothing and has no `BYPASSRLS`. An e2e test proves user A cannot read or write
  user B's rows through the API and through SQL.
- Tables without RLS, listed with the reason in `apps/api/src/database/unscoped-tables.ts`: `users`,
  `sessions`, `login_tokens` (looked up before a user is known; touched only by the auth module),
  `habit_templates`, `podcast_shows`, `podcast_episodes` (shared catalog), `schema_migrations`.
- **Session**: opaque 256-bit token in an `HttpOnly; Secure; SameSite=Lax` cookie; only its SHA-256 is
  stored. Mutations also require the `X-Requested-With: ascend` header (CSRF defense in depth).
- **Magic link**: 256-bit token, stored hashed, 15 minutes, single use, the token travels in the POST body.
  The response is the same whether or not the e-mail exists.
- **Rate limits** (`@nestjs/throttler`): demo creation and magic-link requests per IP; a global ceiling.
  The client IP comes from `X-Forwarded-For`, trusting exactly `TRUST_PROXY_HOPS` proxies.
- **Origin verification**: when `ORIGIN_VERIFY_SECRET` is set, the API refuses requests that do not carry
  it as `X-Origin-Verify` (CloudFront adds it), so the origin cannot be reached around the CDN. One
  middleware covers every path, unknown routes and Swagger included; the container's own health check
  on loopback is the only exception.
- **Uploads**: presigned PUT to a private bucket, images only, size cap, content type checked on confirm;
  served through short-lived presigned GET URLs.
- Secrets come from the environment (Secrets Manager in AWS). Nothing sensitive is logged.

## Web

- State: server state in TanStack Query; a small Zustand store for the audio player and UI preferences.
- **Offline**: the service worker precaches the shell; habit logs, task toggles and morning sessions are
  written through an IndexedDB queue (`Idempotency-Key` per action, replayed in order when online) with
  optimistic updates.
- **Design system** in `apps/web/src/ui`: tokens as CSS variables (dark and light), primitives, charts drawn
  in SVG by hand (ring, radar, heatmap, sparkline) to keep the bundle small.
- **Sound**: `apps/web/src/sound` ports the original synth to the Web Audio API (level-up fanfare, check
  tick, session bells). Off by default until the first user gesture; respects a setting.
- i18n: `en` and `pt-BR` dictionaries per feature; no literal UI text in components.
- Budgets: initial JS <= 200 KB gzip; lazy routes per tab.

## Decisions (ADRs live in `docs/adr/`)

| # | Decision | Why |
|---|---|---|
| 1 | Fargate + RDS instead of Lambda + Aurora auto-pause | A demo link must answer instantly; no cold database |
| 2 | RLS per user with a non-owner runtime role | Isolation enforced by the database, provable by test |
| 3 | Opaque session cookie instead of JWT | Revocable, nothing to leak in storage, simplest correct option |
| 4 | Guest demo accounts instead of a shared demo user | Visitors cannot see or damage each other's data |
| 5 | XP as an append-only ledger | Undo and replays stay consistent; totals are a query |
| 6 | Charts in hand-written SVG | Bundle budget and full control of motion |
| 7 | iTunes Search + RSS for podcasts | Public, keyless, no scraping; audio is never proxied |
| 8 | npm workspaces, no build orchestrator | The repo is small; fewer moving parts |
| 9 | Composite foreign keys `(user_id, id)` between user-owned tables | Foreign key checks bypass RLS; a row must not point at another user's row |
| 10 | Idempotency keys claimed inside the request transaction | Effects and stored answer commit together; concurrent duplicates run once |
| 11 | Weekly habits are judged by the week, outside the day ring | Missing Monday must not spoil Monday when the promise is per week |
