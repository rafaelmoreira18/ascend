# Delivery

Vertical slices; each one works end to end (API, web, tests) before the next starts.

| # | Slice | Done when |
|---|---|---|
| 1 | Skeleton, database with RLS, auth (demo + magic link), habits, Today, design system and shell | A visitor taps **Try the demo** on a phone, lands on Today with 90 days of data, checks a habit and sees XP move. Isolation test passes. |
| 2 | Life Wheel, goals, tasks | Assess the wheel, create a goal from a low area, add tasks, see them in Today. |
| 3 | Insights | Overview, heatmap, wheel over time, per-habit detail, all from SQL. |
| 4 | Morning session and vision board | Run the guided session with uploaded images; it awards XP and marks its habit. |
| 5 | Learn | Search by topic, follow, play, resume; listening time feeds the Learn habit. |
| 6 | Infra, CI, README, polish | `cdk synth` clean, CI green, Playwright phone e2e, Lighthouse PWA check, README with screenshots. |

## Quality bar (every slice)

- Domain rules in `packages/domain` with unit tests (Vitest).
- API e2e (Jest + supertest) against real PostgreSQL: happy path, validation, isolation between two users.
- Web: unit tests for logic and components that hold logic (Vitest + Testing Library).
- No literal UI text or colors in components; `en` and `pt-BR` dictionaries complete.
- `npm run check` (typecheck + lint + unit tests) passes.

## Commands

| Command | What it does |
|---|---|
| `npm run db:up` | PostgreSQL 17 (5450) and Mailpit (SMTP 1045, UI 8045) |
| `npm run migrate` | Applies migrations as `ascend_owner` (also creates roles on a fresh database) and syncs the habit-template catalog. There is no seed command: demo data is written by `POST /auth/demo` |
| `npm run api` | API on http://localhost:3200 (Swagger at `/api/docs`) |
| `npm run web` | Web on http://localhost:4400, proxying `/api` |
| `npm run api:sync` | Regenerates `packages/contracts` from the API's code (no server or database needed) |
| `npm run check` | Typecheck, lint and unit tests of every workspace |
| `npm run e2e:api` | API e2e against the `ascend_test` database |
| `npm run e2e:web` | Browser e2e (Playwright, phone and desktop, with the accessibility pass) of the production build against the real API; boots and stops its own stack on free ports, on the `ascend_test_web` database |
| `npm run lighthouse -w @ascend/web` | Lighthouse against the budgets in `apps/web/e2e/lighthouse.budgets.json` |
| `node scripts/heavy.mjs -- <cmd>` | Runs a heavy command holding the machine-wide lock (installs, builds, test runs) |
