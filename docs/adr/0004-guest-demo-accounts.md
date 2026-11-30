# 4. Guest demo accounts instead of a shared demo user

Status: accepted

## Context

The product must be explorable without signing up, and it only makes sense with history in it: streaks,
a heatmap and a wheel over time are empty on day one. The common shortcut is a single demo user that
every visitor shares. With a shared user, visitors see each other's edits, one person can delete
everything or write something offensive for the next to find, and the demo runs a different code path
from real accounts (read-only flags, resets on a timer).

## Decision

**Try the demo** creates a real account of kind `guest`, isolated like any other, and seeds it with 90
days of realistic data: habits and logs, goals and tasks, three wheel assessments, morning sessions and
followed shows. The guest gets a normal session cookie. An hourly job deletes guests 24 hours after
creation. A guest who adds an e-mail becomes a member in place; nothing is copied.

## Consequences

- A visitor can do anything a member can, and nobody else sees it. There is no demo mode in the code.
- The demo exercises the real stack end to end, including row level security, on every click.
- Each demo costs a seed transaction of a few thousand rows and holds them for a day. Creation is rate
  limited per IP, and API Gateway caps the total request rate, so the table sizes stay bounded.
- The purge must be reliable; it is a cascade delete from `users`, safe to run twice.
- Seeded data must stay believable as features are added, so the seed is maintained with the features.

## Alternatives considered

- **One shared demo user.** Simplest, and wrong for the reasons above.
- **A shared read-only demo.** Safe, but the product is about checking things off; a demo where nothing
  can be changed shows the least interesting half.
- **Demo data generated in the browser.** No server cost, but it would be a second implementation of
  the API that proves nothing about the real one.
