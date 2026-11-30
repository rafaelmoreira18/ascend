# auth

Owns identity: `users`, `sessions`, `login_tokens` (the three tables without RLS that are read before a
user is known). Creates accounts, signs people in and out, serves the profile, purges expired guests.

## Routes

| Route                           | Auth                            | Notes                                                                                                                                               |
| ------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/demo`               | public, 10/hour per IP          | `{ timezone, locale }` -> `201 Me` + cookie. Creates a guest, its default areas and system habits, and runs the demo seeder, all in one transaction |
| `POST /auth/magic-link`         | public or guest, 10/hour per IP | `{ email }` -> `202 {}` always                                                                                                                      |
| `POST /auth/magic-link/consume` | public                          | `{ token, timezone?, locale? }` -> `200 Me` + cookie; `410 link_invalid`                                                                            |
| `POST /auth/logout`             | session                         | `204`, deletes the session, clears the cookie                                                                                                       |
| `GET /me` · `PATCH /me`         | session                         | `Me`; patch takes `displayName`, `locale`, `timezone`, `theme`, `soundEnabled`                                                                      |
| `DELETE /me`                    | session                         | `204`; one `DELETE FROM users`, everything else goes by cascade                                                                                     |

Error codes of this module: `link_invalid` (410), `mail_unavailable` (503, the link could not be sent).

## How it works

- **Session**: `ascend_sid` holds a random 256-bit token (`HttpOnly; SameSite=Lax; Path=/`, `Secure` in
  production). Only its SHA-256 is stored. `SessionService.resolve` runs in the guard, before the request
  transaction, and refreshes `last_seen_at` at most every five minutes. A guest's session never outlives
  the guest. The expiry slides: a session ends `SESSION_TTL_DAYS` after its last use. `resolve` extends
  it (and the guard sends the cookie again with the new `Expires`) only once it is a day behind what a
  new session would get, so an active user costs one write a day; the token does not change.
- **Magic link**: 256-bit token, stored hashed, 15 minutes, single use (an `UPDATE ... WHERE consumed_at
IS NULL` decides the race). The link is `WEB_ORIGIN/auth/link#token=...`: a fragment never reaches a
  server log, and a mail scanner that opens the link cannot spend it, because only the POST does.
- **Sign-in and sign-up are one action**: any address gets a link; consuming it signs in the member
  with that address, else upgrades the guest who asked for it (same id, nothing copied), else creates a
  member. So the answer cannot reveal whether an address is registered.
- **Guest purge**: `GuestPurgeService`, hourly: expired guests, expired sessions, old link tokens. An
  expired guest already stops working at the session check, before the purge deletes it.

## Decisions

- `consume` accepts optional `timezone` and `locale`. The link may be opened on a device the API never
  saw, and a new member needs both from the first screen; without them the account starts as `UTC`/`en`.
- At most 3 links per address per 15 minutes; further requests are accepted and send nothing. The limit
  per IP alone would let one visitor flood somebody else's inbox.
- A mail failure is an error (503), not a silent 202: the answer is the same for every address, so it
  leaks nothing, and the token is rolled back with the request.
- Consuming a link on a device that already had a session revokes that session (rotation).
- The first display name of a member is derived from the address (`ana.souza@` becomes `Ana Souza`).
