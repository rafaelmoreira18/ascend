# 10. Idempotency keys claimed inside the request transaction

Status: accepted

## Context

The PWA writes through an offline queue: each action carries an `Idempotency-Key` and is resent until an
answer arrives. The server must run each (user, key) once, and a replay must get the first answer back.
The usual implementation checks for the key, runs the handler, then stores the answer; two copies of the
same request arriving together both pass the check and both run. Storing the answer outside the request
transaction has the opposite problem: an effect can commit without its answer, or the reverse.

## Decision

The interceptor runs inside the transaction of the request (ADR 2 already gives every request one). It
claims the key first, with `INSERT ... ON CONFLICT DO NOTHING`, runs the handler, then writes the answer
into the claimed row. Effects and stored answer commit together or not at all.

A concurrent request with the same key blocks on the uncommitted row. When the first commits, the second
finds the stored answer and replays it; when the first rolls back, the claim disappears and the second
runs normally. The row also keeps a hash of method, path and body: the same key with another request is
`422 idempotency_key_reused`, never a replay of something else.

## Consequences

- Exactly-once effects per key without locks of our own; the e2e suite sends three identical requests
  at once and gets one execution and two replays.
- A failed request stores nothing, so a corrected retry with the same key runs. Client errors are
  deterministic anyway.
- Keys are user-owned rows under RLS, so no job can see them all. Each user's keys older than 30 days
  are removed by one of that user's own later mutations, and by the cascade when the account is deleted.
- Public routes have no user and therefore no replay protection; demo creation and magic-link requests
  are rate limited instead.
