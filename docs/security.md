# Security

What Ascend defends, against whom, and the test that proves each control. The design is in
[02-architecture.md](02-architecture.md); this page is the checklist behind it. Every claim links to a
test, and a control without a test is listed as such at the end.

## Threat model

Ascend stores personal data of low sensitivity but private by nature: habits, goals, gratitude notes,
vision-board images, listening history, an e-mail address. There are no passwords and no payments.

| Who | What they can do | What they want |
|---|---|---|
| Anonymous visitor | Call any public route, create demo accounts, ask for sign-in links | Exhaust resources, flood somebody's inbox, find out who has an account |
| Signed-in user (a guest is one click away) | Call every route with a valid session and any ids or bodies | Read or change another user's rows |
| Another website open in the victim's browser | Make the browser send requests with the victim's cookie | Act as the victim (CSRF), read answers, frame the app |
| Someone who finds the origin's address | Reach API Gateway without CloudFront | Skip the edge, forge `X-Forwarded-For` to escape rate limits |
| A podcast publisher, or whoever controls a feed URL | Decide where the API's outbound request goes and what comes back | Reach internal addresses (SSRF), exhaust memory |
| Someone with a copy of the database or the logs | Read every stored value | Sign in as a user |

Out of scope: a compromised AWS account or developer machine, a malicious browser extension, denial of
service beyond the rate limits and the API Gateway throttle.

## Controls

Paths are relative to the repository root. API e2e specs run against a real PostgreSQL
(`npm run e2e:api`); browser specs run the production build behind a local stand-in for the edge
(`npm run e2e:web`).

### 1. Isolation between users (row level security)

Every table with a `user_id` has `FORCE ROW LEVEL SECURITY` with `user_id = app.current_user_id()` as
`USING` and `WITH CHECK`. The API connects as `ascend_app`, which owns nothing and cannot bypass RLS, and
sets `app.user_id` per request inside one transaction. Foreign keys between user-owned tables are
composite `(user_id, id)`, because a foreign key check bypasses RLS.

| Claim | Test |
|---|---|
| Every table is protected or listed with a reason; a new table that forgets its policy is detected; the runtime role owns nothing and has no `BYPASSRLS` | `apps/api/test/rls-coverage.e2e-spec.ts` |
| Through the API, user A gets 404 for every read and write on B's rows; through SQL as the runtime role, A sees, updates and deletes nothing of B, cannot insert in B's name, and cannot point a row at one of B's | `apps/api/test/isolation.e2e-spec.ts` |
| The same for each later feature | `apps/api/test/goals.e2e-spec.ts` ("isolation"), `life.e2e-spec.ts`, `insights.e2e-spec.ts`, `morning.e2e-spec.ts`, `vision.e2e-spec.ts` ("isolation"), `learn-listening.e2e-spec.ts` |
| A query cannot run outside the request's transaction, and a public route runs with no user | `apps/api/test/pipeline.e2e-spec.ts` ("transaction per request") |
| The deployed API task never receives the owner or administrator password | `infra/test/database.test.ts` |

### 2. Session

An opaque 256-bit token in the `ascend_sid` cookie: `HttpOnly`, `SameSite=Lax`, `Path=/`, no `Domain`,
and `Secure` whenever the API is not in development (`COOKIE_SECURE`, on by default in production).
Only the SHA-256 of the token is stored, so a database dump signs nobody in. The expiry slides: a session
ends `SESSION_TTL_DAYS` after its last use, extended at most once a day (same token, cookie re-sent with
the new expiry); an expired session is never revived, and a guest's session never outlives the guest.

| Claim | Test |
|---|---|
| Cookie flags on sign-in; only the hash is stored; expired and unknown cookies are refused; logout deletes the session and clears the cookie | `apps/api/test/auth.e2e-spec.ts` ("demo", "session") |
| A session in use is extended to the full TTL with the cookie re-sent, at most once a day; an expired one stays expired; a guest's is capped by the guest | `apps/api/test/auth.e2e-spec.ts` ("sliding expiry") |
| `Secure` is set when configured, absent in development; the default is on in production | `apps/api/test/hardening.e2e-spec.ts` ("headers and cookies"), `apps/api/src/config/app-config.spec.ts` |
| In a real browser the cookie is not readable by scripts, sign-out ends the session and clears the cached reads, a deleted account's cookie opens nothing | `apps/web/e2e/auth.spec.ts`, `apps/web/e2e/pwa.spec.ts` |
| One session cannot act for another account | `apps/api/test/isolation.e2e-spec.ts` |

### 3. Cross-site request forgery

Every mutation must carry `X-Requested-With: ascend`. A cross-site form, image or navigation cannot add a
custom header, and a cross-origin `fetch` that tries triggers a preflight the API never answers (there is
no CORS configuration: web and API share one origin). `SameSite=Lax` is the second layer.

| Claim | Test |
|---|---|
| A mutation without the header is 403, with it and no session 401 | `apps/api/test/auth.e2e-spec.ts` ("requires the X-Requested-With header on mutations") |
| The web client sends it on every mutation (every flow of the browser suite depends on it) | `apps/web/e2e/today.spec.ts` and the rest of `apps/web/e2e` |

### 4. Magic link

256-bit token, stored hashed, valid 15 minutes, single use decided by one `UPDATE ... WHERE consumed_at
IS NULL`. The token travels in the URL fragment (never in a server log) and is spent only by a POST, so a
mail scanner that opens the link cannot burn it. The answer to a request is the same for every address.

| Claim | Test |
|---|---|
| Hash only; works once; one of two simultaneous requests wins; expires; a made-up token is 410 | `apps/api/test/auth.e2e-spec.ts` ("magic link") |
| Same answer for a known and an unknown address; an address being flooded stops receiving mail, silently | same file ("answers the same...", "stops sending...") |
| End to end through a real inbox: request, read the mail, sign in, the link refused the second time, the token gone from the address bar; a guest upgraded in place | `apps/web/e2e/auth.spec.ts` |

### 5. Rate limits and the client address

`@nestjs/throttler`, per client address: demo creation and sign-in links have their own hourly limits,
everything else shares a ceiling per minute; the health check is exempt. The address comes from
`X-Forwarded-For`, trusting exactly `TRUST_PROXY_HOPS` proxies (2 in AWS: CloudFront and API Gateway;
0 by default, which ignores the header).

| Claim | Test |
|---|---|
| The three limits, answered as `429 rate_limited` with `Retry-After` | `apps/api/test/rate-limit.e2e-spec.ts` |
| With two proxies, visitors behind the same edge are counted apart, and whatever a visitor writes into `X-Forwarded-For` does not move them to another counter; with none, the header is ignored | `apps/api/test/hardening.e2e-spec.ts` ("client address behind proxies") |
| API Gateway also throttles the stage (50 req/s) | `infra/test/service.test.ts` |

### 6. Origin verification

CloudFront adds `X-Origin-Verify` with a secret generated per stage; when `ORIGIN_VERIFY_SECRET` is set
the API refuses anything else, so the origin cannot be used around the CDN and control 5 holds. The
comparison is constant-time (SHA-256 of both sides, then `timingSafeEqual`). It is one Express
middleware (`apps/api/src/pipeline/origin.middleware.ts`), mounted right after the security headers:
it runs before the body is parsed and for paths no controller handles, Swagger included. The only
exception is `GET /api/v1/health` from the loopback interface, judged by the socket and not by
`X-Forwarded-For`: the container health check.

| Claim | Test |
|---|---|
| Missing, wrong, shorter, longer and repeated headers are 403 as a problem document; the right one passes; health from loopback passes | `apps/api/test/pipeline.e2e-spec.ts` ("origin verification"), `apps/api/test/hardening.e2e-spec.ts` ("origin verification covers everything...") |
| Unknown paths, the Swagger pages and unparsable bodies are refused too; the exception is one method on one path; `X-Forwarded-For` cannot fake loopback | `apps/api/test/hardening.e2e-spec.ts` |
| The whole browser suite runs with the secret on: the edge stand-in adds the header, and a request sent straight to the API is 403 | `apps/web/e2e/support/stack.ts`, `apps/web/e2e/pwa.spec.ts` ("the API cannot be reached around the edge") |
| CloudFront sends the header and the task receives the same secret | `infra/test/edge.test.ts`, `infra/test/service.test.ts` |

### 7. Response headers and errors

The API sets helmet's defaults (`nosniff`, `X-Frame-Options`, HSTS, `Referrer-Policy: no-referrer`,
cross-origin policies, a `default-src 'self'` CSP for its own Swagger pages), hides `X-Powered-By`, and
answers every `/api/v1` request with `Cache-Control: no-store`. CloudFront overrides the security
headers for the whole site (`infra/lib/constructs/edge.ts`): HSTS for a year, `frame-ancestors 'none'`,
and a CSP without `unsafe-inline` for scripts (the one inline script of `index.html` is admitted by
hash). Errors leave as `application/problem+json` with a stable code; unexpected ones are logged as errors,
with the stack and the request id (`X-Request-Id`, in every answer), and answered as `500 internal` with
nothing else. Upstream failures the code expects (502/503 with their own code) are warnings and 4xx are
debug lines, so the error log only holds what needs attention.

| Claim | Test |
|---|---|
| Headers on successes, refusals and unknown routes; `no-store`; no framework banner | `apps/api/test/hardening.e2e-spec.ts` ("headers and cookies"), `apps/api/test/pipeline.e2e-spec.ts` |
| An unexpected failure is logged with its stack and request id and leaks none of it; malformed and oversized bodies are problems without a stack | `apps/api/test/pipeline.e2e-spec.ts` ("logs an unexpected failure and does not leak it"), `apps/api/test/hardening.e2e-spec.ts` |
| Expected upstream failures are warnings, client mistakes never reach the error log, and no log line carries a query string, cookie or body; an inbound request id that could forge a log line is replaced | `apps/api/test/pipeline.e2e-spec.ts` ("what a failure writes to the log") |
| The app runs under the edge's CSP without a single violation (the suite fails on any) | `apps/web/e2e/support/fixtures.ts` (page watch), `apps/web/e2e/pwa.spec.ts`; the policy served there mirrors `edge.ts` in `apps/web/e2e/support/edge.ts` |
| The distribution's policies | `infra/test/edge.test.ts` |

### 8. Input validation and idempotency

DTOs with `class-validator`, unknown properties rejected, raw SQL with bound parameters only. A mutation
with `Idempotency-Key` runs once per (user, key); the key is claimed in the request's transaction.

| Claim | Test |
|---|---|
| Unknown properties and invalid values are `422 validation_failed` with the fields | every feature spec in `apps/api/test` ("validates...") |
| Run once, replayed, refused when reused with another request, per user, once under concurrency | `apps/api/test/idempotency.e2e-spec.ts`, `apps/api/test/isolation.e2e-spec.ts` |
| A write queued offline, or retried after a lost answer, is applied exactly once | `apps/web/e2e/offline.spec.ts` |

### 9. Uploads

The browser asks for a slot, uploads straight to private storage with a URL signed for one key, one
content type and one size, then confirms; on confirm the API reads the first bytes and checks that they
are the declared image (PNG, JPEG or WebP, 5 MB, 8192 px a side). Images are served only through
short-lived signed URLs. Slots that were never confirmed are swept.

| Claim | Test |
|---|---|
| Slots only for images within the cap; an upload that differs from what was signed is refused; bytes that are not the declared image are rejected and removed; an image is served only through a URL the API signed; one user cannot use another's files | `apps/api/test/vision.e2e-spec.ts` ("upload", "isolation") |
| Signatures cover key, type and size and expire; keys are only what the API generates; the S3 presign covers content type and length | `apps/api/src/modules/storage/storage.spec.ts` |
| The image check itself | `apps/api/src/modules/vision/image-probe.spec.ts` |
| The buckets are private, uploads CORS is limited to the site | `infra/test/storage.test.ts` |

### 10. Outbound requests (podcast feeds)

Feed URLs come from the iTunes directory but are still untrusted. The reader accepts only `http` and
`https` without credentials, resolves the name itself and refuses loopback, private, link-local
(the metadata service included) and other non-public addresses, re-checks on every redirect, and limits
time, size and redirects. Audio is never fetched or proxied.

| Claim | Test |
|---|---|
| Which addresses and URLs are public | `apps/api/src/modules/learn/outbound/address-guard.spec.ts` |
| A name that resolves to loopback is refused at connect time; a redirect to the metadata service is refused; byte, time and redirect limits | `apps/api/src/modules/learn/outbound/node-outbound-http.spec.ts` |
| A feed that is not a feed is refused; the catalog needs a session | `apps/api/test/learn-catalog.e2e-spec.ts` |

### 11. Secrets and logs

Secrets come from the environment (Secrets Manager in AWS). The API logs no cookie, token, body or
query string (a failed request is logged as method, path, outcome and request id); the
HTTP API access log has no headers and no query strings; magic-link tokens travel in a fragment.

| Claim | Test |
|---|---|
| Tokens are stored hashed | `apps/api/test/auth.e2e-spec.ts` |
| What a failed request writes to the log | `apps/api/test/pipeline.e2e-spec.ts` ("what a failure writes to the log") |
| Which secret reaches which task | `infra/test/database.test.ts` |

## Known gaps

- The Swagger pages (`/api/docs`) are served in production too. They describe a public contract and sit
  behind origin verification and the edge's headers, but nothing asks for a session.
- `MAIL_DRIVER=log` (a stage without a mail identity) writes sign-in links to the API log. It exists so
  the demo works before SES is set up; do not invite members to such a stage.
- The SES driver is tested with a stand-in for the SDK (`apps/api/src/modules/mail/drivers.spec.ts`)
  and was exercised by hand against a local endpoint, never against SES itself.
- The infrastructure has been synthesized and unit-tested, not deployed: the value of
  `TRUST_PROXY_HOPS` (2) rests on CloudFront and API Gateway each appending one entry to
  `X-Forwarded-For`, which `infra/README.md` lists as the first thing to verify on a real stage.
- No account lockout exists because there are no passwords; the limits on sign-in links are per address
  (3 per 15 minutes) and per client address (10 per hour).
