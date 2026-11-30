'use strict';
/**
 * Container health check: exit 0 when `GET /api/v1/health` answers 2xx (the endpoint also checks the
 * database). The runtime image has no shell and no curl, so the check is a Node one-liner in a file.
 */
const port = process.env.API_PORT || '3200';

fetch(`http://127.0.0.1:${port}/api/v1/health`, { signal: AbortSignal.timeout(4000) }).then(
  (response) => process.exit(response.ok ? 0 : 1),
  () => process.exit(1),
);
