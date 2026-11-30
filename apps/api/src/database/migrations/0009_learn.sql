-- Learn: a shared cache of public podcast metadata, and what each user follows, queues and listens to.

CREATE TABLE podcast_shows (
  id                  uuid PRIMARY KEY,
  itunes_id           bigint NOT NULL UNIQUE,
  title               text NOT NULL,
  author              text NOT NULL DEFAULT '',
  feed_url            text NOT NULL,
  artwork_url         text,
  genres              text[] NOT NULL DEFAULT '{}',
  description         text NOT NULL DEFAULT '',
  episodes_fetched_at timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
SELECT app.track_updated_at('podcast_shows');

CREATE TABLE podcast_episodes (
  id               uuid PRIMARY KEY,
  show_id          uuid NOT NULL REFERENCES podcast_shows (id) ON DELETE CASCADE,
  guid             text NOT NULL,
  title            text NOT NULL,
  description      text NOT NULL DEFAULT '',
  published_at     timestamptz,
  duration_seconds integer CHECK (duration_seconds >= 0),
  -- The publisher's URL: audio is streamed from its origin, never hosted or proxied.
  audio_url        text NOT NULL,
  artwork_url      text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (show_id, guid)
);
CREATE INDEX podcast_episodes_show_published ON podcast_episodes (show_id, published_at DESC);
SELECT app.track_updated_at('podcast_episodes');

CREATE TABLE podcast_follows (
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  show_id    uuid NOT NULL REFERENCES podcast_shows (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, show_id)
);
SELECT app.enable_user_rls('podcast_follows');

CREATE TABLE listening_progress (
  user_id          uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  episode_id       uuid NOT NULL REFERENCES podcast_episodes (id) ON DELETE CASCADE,
  position_seconds integer NOT NULL DEFAULT 0 CHECK (position_seconds >= 0),
  duration_seconds integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  completed_at     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, episode_id)
);
CREATE INDEX listening_progress_user_recent ON listening_progress (user_id, updated_at DESC);
SELECT app.track_updated_at('listening_progress');
SELECT app.enable_user_rls('listening_progress');

CREATE TABLE queue_items (
  id         uuid PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  episode_id uuid NOT NULL REFERENCES podcast_episodes (id) ON DELETE CASCADE,
  position   integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, episode_id)
);
CREATE INDEX queue_items_user_position ON queue_items (user_id, position);
SELECT app.enable_user_rls('queue_items');

-- Seconds listened per day in the user's time zone; feeds the `learn` system habit.
CREATE TABLE listening_days (
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  day        date NOT NULL,
  seconds    integer NOT NULL DEFAULT 0 CHECK (seconds >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day)
);
SELECT app.track_updated_at('listening_days');
SELECT app.enable_user_rls('listening_days');
