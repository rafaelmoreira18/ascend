-- Plumbing: stored answers of mutations that carried an Idempotency-Key.

CREATE TABLE idempotency_keys (
  user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  key          varchar(200) NOT NULL,
  -- SHA-256 of method, path and body: the same key with another request is an error, not a replay.
  request_hash bytea NOT NULL,
  -- 0 while the first execution is still running inside its transaction.
  status_code  smallint NOT NULL,
  response     jsonb,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);
-- Keys are kept for 30 days. Nobody but their owner can see them, so each user's expired keys are removed
-- by one of that user's own later requests (and by the cascade when the account goes away).
SELECT app.enable_user_rls('idempotency_keys');
