-- Identity. No row level security: these tables are read before a user is known (see unscoped-tables.ts).

CREATE TABLE users (
  id            uuid PRIMARY KEY,
  kind          varchar(10) NOT NULL CHECK (kind IN ('guest', 'member')),
  email         citext UNIQUE,
  display_name  varchar(80) NOT NULL,
  locale        varchar(10) NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'pt-BR')),
  timezone      varchar(64) NOT NULL DEFAULT 'UTC',
  sound_enabled boolean NOT NULL DEFAULT true,
  theme         varchar(10) NOT NULL DEFAULT 'system' CHECK (theme IN ('system', 'dark', 'light')),
  expires_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  -- A guest has no e-mail and always expires; a member has an e-mail and never does.
  CONSTRAINT users_kind_shape CHECK (
    (kind = 'guest' AND email IS NULL AND expires_at IS NOT NULL)
    OR (kind = 'member' AND email IS NOT NULL AND expires_at IS NULL)
  )
);
CREATE INDEX users_guest_expiry ON users (expires_at) WHERE kind = 'guest';
SELECT app.track_updated_at('users');

CREATE TABLE sessions (
  id           uuid PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash   bytea NOT NULL UNIQUE,
  expires_at   timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  user_agent   varchar(400),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user ON sessions (user_id);
CREATE INDEX sessions_expiry ON sessions (expires_at);

CREATE TABLE login_tokens (
  id            uuid PRIMARY KEY,
  email         citext NOT NULL,
  token_hash    bytea NOT NULL UNIQUE,
  expires_at    timestamptz NOT NULL,
  consumed_at   timestamptz,
  -- The guest who asked for the link while signed in: consuming it turns that guest into the member.
  guest_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_tokens_email ON login_tokens (email, created_at);
CREATE INDEX login_tokens_expiry ON login_tokens (expires_at);
