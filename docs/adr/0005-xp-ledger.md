# 5. XP as an append-only ledger

Status: accepted

## Context

Experience points come from many actions (a habit done, a task done, a morning session, an assessment,
a goal achieved, a perfect day), and almost all of them can be undone. Actions also arrive more than
once: the PWA queues writes while offline and replays them, and a user can check, uncheck and check
again within seconds on two devices. A mutable `users.xp` counter has to be incremented and decremented
correctly along every one of those paths; one missed decrement and the total is wrong for good, with no
way to tell how it got there.

## Decision

XP is a ledger. Each award is a row in `xp_events` with the user, the day, the amount, the kind of source
and the id of the thing that earned it; `UNIQUE (user_id, source_type, source_id, day)` makes a repeated
award a no-op. Undoing an action deletes its event. Totals, levels and the XP charts are queries over the ledger.
Modules never write the table directly: they call `XpService.award` and its counterpart.

## Consequences

- Undo and replay cannot drift: the total is derived, so it is correct by construction.
- Every point has an explanation, which is what the Insights charts (XP per day, per source) need
  anyway.
- Rules can change later without a data migration: thresholds and titles are computed, not stored.
- Reading the total is an aggregate instead of a column read. With an index on `(user_id, day)` and a
  few thousand rows per user per year it is cheap; a cached total can be added later if it ever is not.
- Derived awards such as the perfect-day bonus must be recomputed when a habit of that day changes.

## Alternatives considered

- **A counter on the user row.** One fast read; fragile under undo, retries and concurrent devices.
- **A counter plus an audit log.** Two sources of truth that will eventually disagree.
- **Full event sourcing for the domain.** The same idea applied everywhere; far more machinery than one
  ledger table justifies.
