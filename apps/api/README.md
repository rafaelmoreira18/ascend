# @ascend/api

The Ascend API: NestJS 11 on PostgreSQL 17. TypeORM provides the connection pool, transactions and the
migration runner; every query is raw SQL with bound parameters. Isolation between users is enforced by
the database (row level security), not by `WHERE user_id = ...` in the code.

Base URL `http://localhost:3200/api/v1`, Swagger at `/api/docs`, OpenAPI JSON at `/api/docs/openapi.json`.

## Running

Everything heavy goes through the lock (`node scripts/heavy.mjs -- <command>`), from the repository root.

| Command | What it does |
|---|---|
| `npm run db:up` | PostgreSQL 17 on 5450 and Mailpit (SMTP 1045, inbox at http://localhost:8045) |
| `npm run migrate` | Creates the roles and databases when missing (needs `DATABASE_ADMIN_URL`), applies the SQL migrations as `ascend_owner`, syncs the habit-template catalog. `npm run migrate -w @ascend/api -- --test` also prepares `ascend_test` |
| `npm run api` | Builds `@ascend/domain`, then `nest start --watch` on port 3200 |
| `npm run build -w @ascend/api` | `dist/` (`node dist/main.js` serves, `node dist/database/cli.js migrate` migrates) |
| `npm run test -w @ascend/api` | Unit tests of pure helpers (`src/**/*.spec.ts`) |
| `npm run e2e:api` | The e2e suite against `ascend_test` (it prepares and empties that database itself) |
| `npm run api:sync` | Regenerates `packages/contracts` from the code; needs no server and no database |

Every script that loads the API's code (`migrate`, `api`, `test`, `e2e`, `typecheck`, `build`, `openapi`)
first builds `@ascend/domain`, which the API imports compiled: all of them work on a clean clone with no
manual build step.

There is no separate seed command: the shared catalog is synced by `migrate`, and demo data is written
when a visitor calls `POST /auth/demo`.

## Environment

Read once at start-up by `src/config/app-config.ts`; the repository's `.env` is loaded when it exists.

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | required | Runtime role `ascend_app`: DML only, no ownership, `NOBYPASSRLS` |
| `DATABASE_OWNER_URL` | required by `migrate` | `ascend_owner`, owns the schema |
| `DATABASE_ADMIN_URL` | optional | Administrator; when set, `migrate` first creates roles and databases and aligns the role passwords |
| `TEST_DATABASE_URL`, `TEST_DATABASE_OWNER_URL` | required by e2e | The same two roles on `ascend_test` |
| `API_PORT` | `3200` | |
| `WEB_ORIGIN` | `http://localhost:4400` | Magic links point to `WEB_ORIGIN + MAGIC_LINK_PATH + #token=...` |
| `MAGIC_LINK_PATH` | `/auth/link` | Web route that posts the token to `/auth/magic-link/consume` |
| `SESSION_TTL_DAYS` / `GUEST_TTL_HOURS` | `30` / `24` | A session ends this long after its last use (extended at most once a day); a guest account and its session end this long after creation |
| `COOKIE_SECURE` | `true` in production | `Secure` flag of the `ascend_sid` cookie |
| `TRUST_PROXY_HOPS` | `0` | Proxies in front of the API whose `X-Forwarded-For` is trusted (rate limits are per IP) |
| `ORIGIN_VERIFY_SECRET` | unset | When set, requests must carry it as `X-Origin-Verify` (see the pipeline) |
| `MAIL_DRIVER` | `smtp` | `smtp` (Mailpit locally), `ses`, `log` (prints the link), `memory` (tests) |
| `STORAGE_DRIVER` | `local` | `local` (disk, signed URLs served by the API) or `s3`; read by `modules/storage` |
| `STORAGE_LOCAL_DIR`, `STORAGE_SIGNING_SECRET` | `.data/uploads`, required | Local driver only |
| `STORAGE_BUCKET`, `AWS_REGION` | required with `s3` | S3 driver only |
| `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SES_REGION` | see `.env.example` | |
| `THROTTLE_GLOBAL_PER_MINUTE` / `THROTTLE_DEMO_PER_HOUR` / `THROTTLE_MAGIC_LINK_PER_HOUR` | `300` / `10` / `10` | Per IP |
| `DATABASE_POOL_SIZE` | `10` | |

## Request pipeline

Registered in `src/app.module.ts`, in the order a request crosses it:

0. **Origin verification** (`pipeline/origin.middleware.ts`, mounted by `app.setup.ts`): only when
   `ORIGIN_VERIFY_SECRET` is set (AWS). Refuses requests without the matching `X-Origin-Verify` header
   the CDN adds, so nobody reaches the origin around it; a `GET /api/v1/health` from loopback (the
   container's own health check) is the exception. 403 `forbidden`. It is an Express middleware, not a
   guard: it runs before the body is parsed and covers what no guard sees (unknown paths, Swagger).
1. **`ThrottlerGuard`**: the global ceiling per IP; demo creation and magic-link requests have their own
   stricter limits (`pipeline/throttling.ts`). 429 `rate_limited`.
2. **`SessionGuard`** (`pipeline/session.guard.ts`): mutations must carry `X-Requested-With: ascend`
   (403 `forbidden`); the `ascend_sid` cookie is hashed and looked up; routes need a session unless they
   are `@Public()` (401 `unauthenticated`). The result is `request.auth`, read with `@CurrentUser()`.
   A session that is a day behind its full TTL is extended here and its cookie sent again.
3. **`TransactionInterceptor`**: one transaction per request on the runtime role, with
   `SELECT set_config('app.user_id', $1, true)`. It lives in `AsyncLocalStorage`, and `Db.query` refuses
   to run outside of it, so a query can never escape the request's transaction or its user.
4. **`IdempotencyInterceptor`**: a mutation with `Idempotency-Key` runs once per (user, key). The key is
   claimed by an INSERT in the same transaction as the effects; a replay returns the stored answer with
   `Idempotency-Replayed: true`; the same key with another request is 422 `idempotency_key_reused`. A
   request that fails stores nothing, so a corrected retry runs.
5. **Validation**: DTOs with `class-validator`, unknown properties rejected. 422 `validation_failed` with
   `fields`: property path to the names of the rules it broke (`{ "name": ["isNotEmpty"] }`).
6. **`ProblemFilter`**: every error leaves as `application/problem+json`
   `{ type, title, status, code, detail?, fields? }`. Unexpected errors are answered as 500 `internal`
   with nothing else. Each failure is one log line, `METHOD path -> status code [request <id>]`, at the
   level of who must act: `error` with the stack for an unexpected failure, `warn` for an upstream the
   code knows may fail (502/503 with their own code: `catalog_unavailable`, `feed_unavailable`,
   `mail_unavailable`), `debug` for 4xx (off in production). Never the query string, headers or body.

Every answer carries `X-Request-Id` (`pipeline/request-id.ts`, the first middleware): the id API Gateway
or CloudFront gave the request when there is one, a new UUID otherwise. It is the id in the log lines.

## Where things are

```
src/
  main.ts, app.module.ts, app.setup.ts   bootstrap; app.setup is shared by the server, e2e and the OpenAPI export
  openapi.ts                             writes the OpenAPI document without a server or a database
  config/                                environment
  common/                                AppError, auth context decorators, ids (UUID v7), tokens, params, validators
  pipeline/                              middleware (request id, origin), guards, interceptors, filter, validation, throttling
  database/
    db.service.ts                        Db: query/one/execute (in the transaction), transaction, unscoped
    migrations/NNNN_description.sql      the whole schema; never edited after merge
    migrator.ts, bootstrap.ts, cli.ts    migration runner, roles and databases, `migrate` command
    unscoped-tables.ts                   the tables without RLS, each with its reason
  modules/
    auth/      demo, magic link, session, profile, guest purge
    habits/    habits, logs for the five kinds, templates, XP and perfect-day reconciliation
    xp/        the ledger other modules award through
    today/     the read model of the first screen
    life/      life areas and the Life Wheel assessments
    goals/     goals and their tasks
    insights/  read models: overview, heatmap, wheel over time, goals, one habit
    morning/   the morning session of a day
    vision/    upload slots, files, the vision board, the sweep of orphaned uploads
    learn/     podcast catalog (iTunes + RSS), follows, queue, listening progress, feed refresh
    demo/      the demo seeder: a registry of ordered steps (vision and learn register their own)
    storage/   the storage port and its drivers (local disk, S3)
    mail/      the mail port and its drivers
    health/    GET /health
test/          e2e (Jest + supertest) against the real database
```

Each module has a `README.md` with its routes, error codes and decisions.

## Rules for new code

- `controller -> service -> sql`. A module only queries its own tables; `today` and `insights` (read
  models) and the demo seeder are the exceptions. To write into another module, call its exported service
  (`XpService.award`, `HabitsService.provisionSystemHabits`).
- INSERTs take the owner from the database: `user_id = app.current_user_id()`, never from the request.
- A new user-owned table: `user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE`,
  `UNIQUE (user_id, id)`, `SELECT app.enable_user_rls('<table>')`, and children reference
  `(user_id, <parent>_id)`. `test/rls-coverage.e2e-spec.ts` fails if the policy is missing; a table that
  really is shared goes into `unscoped-tables.ts` with the reason.
- Ids are UUID v7 from `common/ids.ts`. Dates of the user (`date` columns) are `YYYY-MM-DD` strings.
- Rules both sides need (streaks, schedules, levels, day math) live in `@ascend/domain`; the API calls
  them instead of re-implementing them in SQL.
- DTOs carry `@ApiSchema({ name })`: that name becomes the exported type in `@ascend/contracts`. Run
  `npm run api:sync` after changing a route or a DTO.
