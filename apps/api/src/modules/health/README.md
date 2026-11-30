# health

`GET /health` (public, not rate limited) -> `200 { "status": "ok" }` while the API reaches the database,
500 `internal` otherwise. It is what the container health check and the load balancer call.

When origin verification is on (`ORIGIN_VERIFY_SECRET`), this is the one route the middleware
(`pipeline/origin.middleware.ts`, `HEALTH_PATH`) answers without the header, and only for a `GET` whose
socket is loopback: the container's own health check. Moving the route means moving that constant;
`test/hardening.e2e-spec.ts` fails if they drift apart.
