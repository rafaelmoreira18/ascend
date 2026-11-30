# 3. Opaque session cookie instead of JWT

Status: accepted

## Context

The web and the API share one origin (CloudFront serves both), the client is a browser PWA, and there
is exactly one API consuming the credential. Sessions must be revocable: signing out, deleting an
account and purging a guest after 24 hours all have to take effect immediately. The API already loads
the user on every request to set the row-level-security context, so a database round trip per request
is not something a stateless token would save.

## Decision

A session is a random 256-bit token sent in an `HttpOnly; Secure; SameSite=Lax` cookie named
`ascend_sid`. The database stores only its SHA-256, with an expiry and a last-seen time. Mutations must
also carry `X-Requested-With: ascend` as a second barrier against cross-site requests. Magic-link tokens
follow the same rule: random, stored hashed, single use, 15 minutes.

## Consequences

- Revocation is a `DELETE`. There is no token lifetime to wait out and no deny-list to maintain.
- Nothing readable by JavaScript: an XSS bug cannot exfiltrate the credential, and nothing sits in
  `localStorage` or IndexedDB next to the offline queue.
- A leaked database dump does not contain usable sessions, only hashes of high-entropy tokens.
- One indexed lookup per request. It shares the request's transaction, so the cost is not measurable.
- The cookie only works first-party. A native client or a third-party integration would need a
  different credential; none is planned.

## Alternatives considered

- **JWT access token plus refresh token.** Stateless verification is its selling point and we do not
  need it; in exchange we would own key rotation, token storage in the browser and a revocation list,
  which brings the state back.
- **JWT inside an HttpOnly cookie.** Fixes storage, keeps the revocation problem.
- **A hosted identity provider.** Good for passwords and social sign-in; heavy for one e-mail link flow
  and anonymous guests, and it would put a third party in front of the demo button.
