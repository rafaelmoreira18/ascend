-- Progress: the XP ledger and the morning sessions.

-- XP is never a counter. Each award is one row, unique per source and day, so awarding twice is a no-op
-- and undoing an action deletes its row. Totals and levels are a query.
CREATE TABLE xp_events (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  day         date NOT NULL,
  source_type varchar(20) NOT NULL CHECK (source_type IN ('habit', 'task', 'morning', 'wheel', 'goal', 'perfect_day')),
  -- The habit, task, session, assessment or goal that earned it; the user for a perfect day.
  source_id   uuid NOT NULL,
  amount      integer NOT NULL CHECK (amount > 0),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, source_type, source_id, day)
);
CREATE INDEX xp_events_user_day ON xp_events (user_id, day);
SELECT app.enable_user_rls('xp_events');

CREATE TABLE morning_sessions (
  id               uuid PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  day              date NOT NULL,
  gratitudes       text[] NOT NULL DEFAULT '{}' CHECK (cardinality(gratitudes) <= 3),
  outcomes         text[] NOT NULL DEFAULT '{}' CHECK (cardinality(outcomes) <= 3),
  duration_seconds integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  completed_at     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, day)
);
SELECT app.track_updated_at('morning_sessions');
SELECT app.enable_user_rls('morning_sessions');
