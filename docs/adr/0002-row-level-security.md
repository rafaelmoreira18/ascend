# 2. Row level security per user with a non-owner runtime role

Status: accepted

## Context

Every table of user data carries a `user_id`, and the worst bug this product can have is one account
reading or changing another's rows. Guarding against it only in application code means every query, in
every module, forever, has to remember its `WHERE user_id = ...`; one forgotten clause in a read model
is a data leak that no type checker sees. Queries here are mostly hand-written SQL, which makes the
mistake easier to make, not harder.

## Decision

Let PostgreSQL enforce the boundary. Every table with a `user_id` has
`USING (user_id = app.current_user_id())` and the same `WITH CHECK`, with `FORCE ROW LEVEL SECURITY`.
Two roles exist: `ascend_owner` owns the schema and runs migrations; `ascend_app` is what the API
connects as, owns nothing and has no `BYPASSRLS`. Each request runs in one transaction that first sets
`app.user_id` with `set_config(..., true)`, so the setting dies with the transaction. Tables that cannot
be scoped (identity lookups, shared catalogs) are listed with a reason in `unscoped-tables.ts`. The
deployment keeps the two passwords in separate secrets, and only the one-off migrate task can read the
owner's.

## Consequences

- A query that forgets its filter returns the caller's rows, not everyone's. Isolation is the default.
- It is provable: an e2e test shows that user A cannot read or write user B's rows through the API and
  through SQL as `ascend_app`; the infrastructure tests show the API task holds no other credential.
- One transaction per request and one extra statement at its start; negligible at this scale.
- Public routes run without a user and can only touch the unscoped tables, so that list is a reviewed
  attack surface. A new table without RLS must be added to it explicitly.
- Policies are part of the schema: every migration that adds a user-owned table must add its policy.

## Alternatives considered

- **Filters in application code only.** No database work, but the guarantee is as strong as the least
  careful query.
- **A schema or database per user.** Strong isolation; unmanageable migrations and connections for
  thousands of short-lived guest accounts.
- **RLS with the table owner as the runtime role.** Owners bypass policies unless forced, and can drop
  them; a single compromised connection would undo the whole scheme.
