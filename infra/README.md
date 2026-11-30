# Ascend infrastructure

AWS CDK app (TypeScript) that implements the "Runtime" and "Security" sections of
[`docs/02-architecture.md`](../docs/02-architecture.md). One CloudFormation stack per stage:
`Ascend-dev` and `Ascend-prod`, both in `us-east-1` unless `lib/config.ts` says otherwise.

```mermaid
flowchart LR
  browser([Browser / PWA])

  subgraph cdn[CloudFront distribution]
    direction TB
    fn[Function: SPA rewrite]
    hdr[Response headers policies<br/>CSP, HSTS, cache-control]
  end

  browser -- HTTPS --> cdn
  cdn -- "default, /assets/* (OAC)" --> web[(S3 web<br/>private)]
  cdn -- "/api/* (no cache,<br/>cookies and headers forwarded,<br/>X-Origin-Verify)" --> apigw[API Gateway<br/>HTTP API]

  subgraph vpc[VPC, two AZs, no NAT gateway]
    direction LR
    subgraph isolated[Isolated subnets]
      link[VPC link ENIs<br/>sg: link]
      rds[(RDS PostgreSQL 17<br/>t4g.micro, encrypted<br/>sg: database)]
    end
    subgraph public[Public subnets]
      task[Fargate task, ARM64<br/>NestJS, public IP<br/>sg: task]
      migrate[[Migrate task<br/>one-off, same image]]
    end
  end

  apigw --> link
  link -- "3200 only" --> task
  cloudmap{{Cloud Map<br/>SRV api.STAGE.ascend.internal}} -. resolves .- apigw
  task -. registers .- cloudmap
  task -- "5432, TLS,<br/>as ascend_app" --> rds
  migrate -- "as ascend_owner" --> rds
  task -- "presign, list, delete" --> uploads[(S3 uploads<br/>private, CORS)]
  browser -- "presigned PUT / GET" --> uploads
  task -- "feeds, SES" --> internet((Internet))

  secrets[[Secrets Manager<br/>admin / owner / runtime]] -. injected at start .-> task
  secrets -.-> migrate
  alarms[CloudWatch alarms<br/>5xx, no task, DB CPU] --> sns[SNS topic]
```

## What is in a stage

| Piece | Where | Notes |
|---|---|---|
| Network | `lib/constructs/network.ts` | Public and isolated subnets, no NAT. Security groups form a chain: VPC link → task (3200) → database (5432). Nothing admits the internet. |
| Database | `lib/constructs/database.ts` | PostgreSQL 17, `db.t4g.micro`, gp3 20 GB, encrypted, TLS forced, isolated subnets. Three secrets: master (`ascend_admin`), `ascend_owner`, `ascend_app`. |
| Buckets | `lib/constructs/storage.ts` | `web` (read by CloudFront through OAC) and `uploads` (presigned PUT/GET, CORS limited to the site origin, incomplete uploads aborted after a day). |
| API | `lib/constructs/api-service.ts` | Image built from `apps/api/Dockerfile` as a CDK asset (no ECR repository in the stack). One Fargate task, ARM64, 0.25 vCPU / 0.5 GB, circuit breaker with rollback, container health check on `/api/v1/health`. A second task definition runs migrations. |
| HTTP API | `lib/constructs/http-api.ts` | `ANY /api/{proxy+}` → VPC link → Cloud Map → task. Throttled at 50 req/s (burst 100). Access log without headers or query strings; its request id is passed to the API as `X-Request-Id`. |
| Edge | `lib/constructs/edge.ts` | One distribution: S3 by default with a single-page-app rewrite, `/assets/*` immutable, `/api/*` uncached with cookies and headers forwarded. Security headers on every behaviour. |
| Alarms | `lib/constructs/observability.ts` | API 5xx, no running task, database CPU → SNS topic (`alarmEmail` subscribes an address). |
| Deploy role | `lib/constructs/deploy-role.ts` | Only when `ascend:githubRepository` is set: the role `.github/workflows/deploy.yml` assumes through GitHub OIDC. |

Per-stage values (sizes, retention, deletion protection, optional domain, SES identity and alarm address)
are in [`lib/config.ts`](lib/config.ts).

### How the API gets its configuration

The task definitions use the variable names of `.env.example`. Two things differ from a laptop:

- **Connection URLs are assembled inside the container.** ECS can inject a secret into a variable but
  cannot interpolate it into a string, so the task receives `DATABASE_HOST`, `DATABASE_PORT`,
  `DATABASE_NAME`, `DATABASE_SSLMODE`, a user and a password, and
  [`docker/runtime-env.cjs`](docker/runtime-env.cjs) (preloaded with `NODE_OPTIONS=--require`) builds
  `DATABASE_URL`, `DATABASE_OWNER_URL` and `DATABASE_ADMIN_URL` before the application loads.
- **Who gets which password.** The API task receives only the `ascend_app` password. The owner and master
  passwords exist only in the migrate task definition, which has its own roles. This is the
  infrastructure half of the row-level-security guarantee, and `test/database.test.ts` pins it.

| Variable | API task | Migrate task |
|---|---|---|
| `NODE_ENV=production`, `DATABASE_HOST/PORT/NAME`, `DATABASE_SSLMODE=verify-full` | yes | yes |
| `DATABASE_USER=ascend_app` + `DATABASE_PASSWORD` (secret) → `DATABASE_URL` | yes | yes (to create the role) |
| `DATABASE_OWNER_USER` + `DATABASE_OWNER_PASSWORD` (secret) → `DATABASE_OWNER_URL` | **no** | yes |
| `DATABASE_ADMIN_USER` + `DATABASE_ADMIN_PASSWORD` (secret) → `DATABASE_ADMIN_URL` | **no** | yes |
| `API_PORT`, `WEB_ORIGIN`, `AWS_REGION` | yes | no |
| `SESSION_TTL_DAYS`, `GUEST_TTL_HOURS` (from `lib/config.ts`), `COOKIE_SECURE=true` | yes | no |
| `TRUST_PROXY_HOPS=2` (CloudFront and API Gateway) | yes | no |
| `MAIL_DRIVER` (`ses` with a mail identity, `log` without), `MAIL_FROM` (with a mail identity) | yes | no |
| `STORAGE_DRIVER=s3`, `STORAGE_BUCKET` | yes | no |
| `ORIGIN_VERIFY_SECRET` (secret; CloudFront sends it as `X-Origin-Verify`) | yes | no |

`test/service.test.ts` pins the exact list of the API task. Variables of `.env.example` that are absent on
purpose: `STORAGE_SIGNING_SECRET` and `STORAGE_LOCAL_DIR` (local-disk driver only; the S3 driver signs
with the task role), `SMTP_*` (SMTP driver only), `SES_REGION` (falls back to `AWS_REGION`), and
`MAGIC_LINK_PATH`, `DATABASE_POOL_SIZE` and `THROTTLE_*`, whose defaults are the intended values.

The task role may put, get and delete objects of the uploads bucket and list that bucket (the hourly
sweep of uploads whose account is gone; it is also what makes S3 answer 404 instead of 403 for a missing
object), and send from the SES identity when there is one. Nothing else.

The database itself is not created by RDS: the first migration run creates `ascend` owned by
`ascend_owner` (the API's bootstrap does this through `DATABASE_ADMIN_URL`), which is why the master user
connects to `postgres`.

## Commands

Run from the repository root; heavy commands go through the lock as everywhere else in this repository.

```bash
node scripts/heavy.mjs -- npm run typecheck -w @ascend/infra
node scripts/heavy.mjs -- npm run test -w @ascend/infra        # aws-cdk-lib/assertions, both stages
node scripts/heavy.mjs -- npm run synth -w @ascend/infra       # needs no AWS credentials
```

Synthesis never calls AWS: availability zones are named in the config, nothing is looked up, and without
an account in the environment the templates fall back to the `AWS::AccountId` pseudo parameter.

### Trying the image locally

The image the task runs can be started against a throwaway PostgreSQL on a Docker network of its own,
with no port published on the host. The connection is composed from the same parts ECS injects;
`DATABASE_SSLMODE` is left out because the local server has no certificate, and storage uses the local
driver on a tmpfs so nothing reaches AWS.

```bash
node scripts/heavy.mjs --timeout=30 -- docker build -f apps/api/Dockerfile -t ascend-api-verify .
docker network create ascend-verify
docker run -d --name ascend-verify-pg --network ascend-verify -e POSTGRES_PASSWORD=verify-admin postgres:17-alpine

DB="-e DATABASE_HOST=ascend-verify-pg -e DATABASE_PORT=5432 -e DATABASE_NAME=ascend -e DATABASE_USER=ascend_app -e DATABASE_PASSWORD=verify-app"
docker run --rm --network ascend-verify $DB \
  -e DATABASE_OWNER_USER=ascend_owner -e DATABASE_OWNER_PASSWORD=verify-owner \
  -e DATABASE_ADMIN_USER=postgres -e DATABASE_ADMIN_PASSWORD=verify-admin \
  ascend-api-verify node dist/database/cli.js migrate
docker run -d --name ascend-verify-api --network ascend-verify --read-only --tmpfs /data:uid=65532,gid=65532 $DB \
  -e WEB_ORIGIN=https://ascend.example -e MAIL_DRIVER=log -e TRUST_PROXY_HOPS=2 -e ORIGIN_VERIFY_SECRET=verify-origin \
  -e STORAGE_DRIVER=local -e STORAGE_LOCAL_DIR=/data/uploads -e STORAGE_SIGNING_SECRET=verify-signing \
  ascend-api-verify

# The container's own health check (loopback, no header) must pass with origin verification on.
docker inspect --format '{{.State.Health.Status}}' ascend-verify-api        # healthy after a few seconds
docker run --rm --network ascend-verify ascend-api-verify node -e \
  "fetch('http://ascend-verify-api:3200/api/v1/health').then((r) => console.log(r.status))"   # 403: no edge header

docker rm -fv ascend-verify-api ascend-verify-pg && docker network rm ascend-verify && docker rmi ascend-api-verify
```

## First deploy, by hand

Prerequisites: AWS CLI v2 with credentials for the target account, Docker running (the image is built
locally, for `linux/arm64`), Node 24.

```bash
cd infra
export AWS_REGION=us-east-1
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)

# 1. Once per account and region: the CDK bootstrap stack (asset bucket, image repository, deploy roles).
npx cdk bootstrap aws://$ACCOUNT/$AWS_REGION

# 2. Optional, once per account: let GitHub Actions deploy. Write "owner/name" into the
#    `ascend:githubRepository` key of cdk.json and commit it, then create the identity provider
#    (skip this command if the account already has one for token.actions.githubusercontent.com).
npx cdk deploy Ascend-github-oidc

# 3. Everything except a running API: the database is still empty, so a task would fail its health
#    check and the circuit breaker would roll the whole stack back.
npx cdk deploy Ascend-dev -c ascend:apiDesiredCount=0

# 4. Create the roles and the database, apply the migrations.
scripts/migrate.sh dev

# 5. Start the API.
npx cdk deploy Ascend-dev

# 6. Publish the web.
(cd .. && npm run build -w @ascend/web)
scripts/publish-web.sh dev ../apps/web/dist
```

The site URL is the `SiteUrl` output. After that, a deploy is steps 5, 4 and 6 in that order, which is
what `.github/workflows/deploy.yml` does. Migrations therefore run a minute or two after the new code
starts: write them so that the previous and the next version of the API both work against the migrated
schema (add first, remove in a later release).

For GitHub Actions, create the environments `dev` and `prod` in the repository settings, set the variable
`AWS_DEPLOY_ROLE_ARN` of each to the stack's `DeployRoleArn` output, and add required reviewers to `prod`.

### Optional settings

In `lib/config.ts`, per stage:

- `domain: { name, certificateArn }` serves the site on your own host. The certificate must be in
  `us-east-1`; point a CNAME or alias at the `DistributionDomainName` output yourself.
- `mail: { identity, from }` creates the SES identity and switches the API to `MAIL_DRIVER=ses`. For a
  domain, publish the three `MailDkimRecord*` outputs as CNAMEs. A new SES account is in the sandbox and
  only delivers to verified addresses: request production access in the SES console before inviting
  users. Without `mail`, sign-in links are only written to the API log (`MAIL_DRIVER=log`); the demo works.
- `alarmEmail` subscribes an address to the alarm topic (confirm the e-mail AWS sends).

### Things to verify on the first real deploy

This stack has been synthesized and unit-tested, never deployed. Check these once:

- `curl https://<site>/api/v1/health` answers 200, and so does a client-side route such as `/today`.
- The access log (`/ascend/<stage>/http-api`) and the API agree on the client address. `TRUST_PROXY_HOPS=2`
  assumes CloudFront and API Gateway each append one entry to `X-Forwarded-For`.
- A request sent straight to the `HttpApiEndpoint` output is answered 403, and the same request through
  the site is not.
- The `X-Request-Id` of an API answer is the `requestId` of the matching access-log line (the
  integration overwrites the header with `$context.requestId`).
- The hourly storage sweep logs no `AccessDenied` (`/ascend/<stage>/api`), and confirming an upload that
  never happened answers 4xx, not 500.
- The migration bootstrap works as an RDS master user, which is not a PostgreSQL superuser.
- The content security policy does not block anything the web needs (open the browser console once).
  The inline theme script of `index.html` is admitted by hash, computed at synth time from
  `apps/web/dist/index.html` (or the source file when the web has not been built), so build the web
  before deploying, as the workflow does.

### Known limits

- The HTTP API's own endpoint (`HttpApiEndpoint` output) answers without CloudFront, but only with
  `403 forbidden`: the API refuses every request whose `X-Origin-Verify` does not match
  `ORIGIN_VERIFY_SECRET`, unknown paths and Swagger included (the container health check from loopback
  excepted). Such requests still reach the task and count against the stage throttle; the secret is not
  rotated automatically, and rotating it means a deploy (CloudFront and the task read it at deploy time).
- Role passwords are set when the roles are created. Rotating a secret afterwards also needs an
  `ALTER ROLE ... PASSWORD` as the master user.
- One task also means the in-process schedules run twice for a moment during a deployment (the new task
  starts before the old one stops). The jobs are idempotent deletes and refreshes.
- Old hashed files under `assets/` are never deleted by `publish-web.sh`; empty the prefix now and then.

## Cost

**An estimate, not a quote.** On-demand list prices for `us-east-1`, 730 hours per month, one stage, light
traffic (about 100,000 API requests and a few GB of transfer). Free-tier allowances and taxes are ignored;
check the [AWS Pricing Calculator](https://calculator.aws/) before relying on it.

| Item | Arithmetic | USD / month |
|---|---|---|
| Fargate, ARM64, 0.25 vCPU | 0.25 × $0.03238 × 730 h | 5.91 |
| Fargate, 0.5 GB | 0.5 × $0.00356 × 730 h | 1.30 |
| Public IPv4 address of the task | $0.005 × 730 h | 3.65 |
| RDS `db.t4g.micro`, single AZ | $0.016 × 730 h | 11.68 |
| RDS storage, gp3 | 20 GB × $0.115 | 2.30 |
| Secrets Manager | 4 secrets × $0.40 | 1.60 |
| Route 53 private hosted zone (Cloud Map namespace) | 1 × $0.50 | 0.50 |
| API Gateway HTTP API | 0.1 M requests × $1.00 / M | 0.10 |
| CloudWatch Logs | about 0.5 GB ingested × $0.50 | 0.25 |
| CloudWatch alarms | 3 × $0.10 | 0.30 |
| ECR storage (bootstrap repository) | about 1 GB × $0.10 | 0.10 |
| S3 (web and uploads) | about 1 GB × $0.023 | 0.02 |
| CloudFront | within the always-free 1 TB and 10 M requests | 0.00 |
| VPC link, S3 gateway endpoint, SNS, SES at this volume | no hourly charge | 0.00 |
| **Total** | | **about 28** |

What moves the number: the database is half of it, and a second stage doubles everything. A NAT gateway,
had we used one, would add about $33 a month on its own ($0.045 × 730 h, before data), which is the reason
the task sits in a public subnet. Each one-off migrate run costs a fraction of a cent.

## Tear down

```bash
cd infra

# dev: everything goes, including the database, the uploads and the logs.
npx cdk destroy Ascend-dev

# prod is protected on purpose. In this order:
aws cloudformation update-termination-protection --stack-name Ascend-prod --no-enable-termination-protection
aws rds modify-db-instance --db-instance-identifier ascend-prod --no-deletion-protection --apply-immediately
npx cdk destroy Ascend-prod
```

`Ascend-prod` leaves behind, by design: a final database snapshot, the uploads bucket
(`ascend-prod-uploads-<account>-<region>`), the owner and runtime secrets, and the log groups.
Delete them by hand when they are no longer needed; the bucket and the log group names are fixed, so a
later redeploy of the same stage fails until they are gone. `Ascend-github-oidc` and the CDK bootstrap
stack (`CDKToolkit`) are shared and are removed separately, last.
