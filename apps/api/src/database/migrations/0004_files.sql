-- Uploaded files (vision board and goal images). Created before goals, which may point at one.

CREATE TABLE files (
  id           uuid PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  storage_key  varchar(300) NOT NULL UNIQUE,
  content_type varchar(100) NOT NULL,
  size_bytes   bigint NOT NULL CHECK (size_bytes >= 0),
  -- `pending` until the upload is confirmed; pending rows older than one hour are purged.
  status       varchar(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready')),
  width        integer CHECK (width > 0),
  height       integer CHECK (height > 0),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, id)
);
CREATE INDEX files_user_status ON files (user_id, status, created_at);
SELECT app.track_updated_at('files');
SELECT app.enable_user_rls('files');
