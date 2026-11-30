# 1. Fargate and RDS instead of Lambda and Aurora auto-pause

Status: accepted

## Context

Ascend is a portfolio product: most visitors arrive once, from a link, and decide in a few seconds whether
it is worth a look. The first thing they do is tap **Try the demo**, which creates a guest account and
seeds 90 days of data in one request. Traffic is tiny and irregular, so the cheapest design on paper is
one that scales to zero: Lambda for the API and Aurora Serverless v2 with auto-pause for the database.
Scaling to zero has a price, paid at the worst moment: a paused Aurora cluster takes on the order of
fifteen seconds to resume, and a NestJS cold start on Lambda adds one or two more. The API also runs
scheduled work in-process (purging expired guests, refreshing podcast feeds), which needs something that
is always on or a second mechanism to trigger it.

## Decision

Run the API as one always-on ECS Fargate task (ARM64, 0.25 vCPU, 0.5 GB) and the database as a single
RDS PostgreSQL 17 `db.t4g.micro` instance. Put an API Gateway HTTP API with a VPC link in front of the
task instead of a load balancer, and give the task a public address instead of a NAT gateway; both
replace a fixed monthly charge with a free or usage-priced equivalent.

## Consequences

- The demo answers at once at any hour; there is no cold path to explain to a visitor.
- A fixed cost of about 28 USD a month per stage (see `infra/README.md`), with or without traffic.
- One task is a single point of failure. ECS replaces it within a minute or two, the deployment circuit
  breaker rolls back a bad release, and an alarm fires when no task is running. That is acceptable here.
- A plain NestJS process: the same code runs locally, in CI and in production, with no handler adapter.
- `@nestjs/schedule` works as written. Going beyond one task later means moving the schedules out first.

## Alternatives considered

- **Lambda + Aurora Serverless v2 with auto-pause.** Cheapest when idle; rejected for the resume delay
  on exactly the request that matters.
- **Lambda + always-on RDS.** Removes the database pause but keeps cold starts, needs RDS Proxy or
  careful pooling, and needs EventBridge for the schedules. More parts for no saving worth having.
- **App Runner.** Simpler, but costs more at this size, and its private database access is paid per hour.
- **A single EC2 instance.** Cheapest always-on option; rejected because patching and process
  supervision become our job.
