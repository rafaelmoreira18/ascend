# 9. Composite foreign keys between user-owned tables

Status: accepted

## Context

Row level security (ADR 2) decides which rows a statement can see and write. It does not decide what a
foreign key may point at: PostgreSQL checks referential integrity with the rights of the table owner and
skips the policies. With plain keys, user A could create a habit whose `life_area_id` or `goal_id` is a
row of user B. Nothing would be read through it directly, but joins in read models would start to mix
users, and deleting B's goal would silently change A's habit. Checking the reference in each service
before writing puts the boundary back in application code, which is what ADR 2 set out to avoid.

## Decision

Every user-owned table has `UNIQUE (user_id, id)`, and every reference from one user-owned table to
another is composite: `FOREIGN KEY (user_id, goal_id) REFERENCES goals (user_id, id)`. Optional links
use `ON DELETE SET NULL (goal_id)`, which clears only the link column. A new table gets the same shape;
`apps/api/README.md` states the rule.

## Consequences

- A row can only point at a row of the same user, enforced by the database for every writer.
- The API turns the violation (SQLSTATE 23503) into `422 validation_failed` naming the field, the same
  answer a non-existent id gets, so nothing is revealed about other users' ids.
- One extra unique index per parent table. Small tables, negligible cost.
- `test/isolation.e2e-spec.ts` proves it as the runtime role: a cross-user reference is rejected.
