-- Habits, their daily logs, and the shared template catalog.

CREATE TABLE habits (
  id           uuid PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  life_area_id uuid,
  goal_id      uuid,
  name         varchar(80) NOT NULL,
  detail       varchar(280) NOT NULL DEFAULT '',
  icon         varchar(40) NOT NULL,
  kind         varchar(10) NOT NULL CHECK (kind IN ('build', 'quit', 'count', 'timed', 'weekly')),
  -- A count, minutes, or times per week; always 1 for build and quit.
  target       integer NOT NULL DEFAULT 1 CHECK (target >= 1),
  unit         varchar(20),
  -- 0 = Sunday. A day outside the list neither breaks nor extends a streak.
  weekdays     smallint[] NOT NULL DEFAULT '{0,1,2,3,4,5,6}',
  xp           integer NOT NULL CHECK (xp BETWEEN 0 AND 100),
  -- The habits the product feeds by itself: `learn` (listening time) and `morning` (morning session).
  system_key   varchar(20) CHECK (system_key IN ('learn', 'morning')),
  started_on   date NOT NULL,
  archived_at  timestamptz,
  position     integer NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, id),
  CONSTRAINT habits_weekdays_valid CHECK (
    cardinality(weekdays) BETWEEN 1 AND 7 AND weekdays <@ ARRAY[0, 1, 2, 3, 4, 5, 6]::smallint[]
  ),
  CONSTRAINT habits_target_by_kind CHECK (
    (kind IN ('build', 'quit') AND target = 1) OR (kind = 'weekly' AND target <= 7)
    OR (kind = 'timed' AND target <= 1440) OR (kind = 'count' AND target <= 100000)
  ),
  FOREIGN KEY (user_id, life_area_id) REFERENCES life_areas (user_id, id) ON DELETE SET NULL (life_area_id),
  FOREIGN KEY (user_id, goal_id) REFERENCES goals (user_id, id) ON DELETE SET NULL (goal_id)
);
CREATE UNIQUE INDEX habits_user_system_key ON habits (user_id, system_key) WHERE system_key IS NOT NULL;
CREATE INDEX habits_user_position ON habits (user_id, position);
CREATE INDEX habits_user_goal ON habits (user_id, goal_id) WHERE goal_id IS NOT NULL;
SELECT app.track_updated_at('habits');
SELECT app.enable_user_rls('habits');

CREATE TABLE habit_logs (
  id         uuid PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  habit_id   uuid NOT NULL,
  day        date NOT NULL,
  -- A day without a row is pending. `partial` is a count or timed habit below its target.
  status     varchar(10) NOT NULL CHECK (status IN ('done', 'slipped', 'partial')),
  value      integer NOT NULL DEFAULT 0 CHECK (value >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (habit_id, day),
  FOREIGN KEY (user_id, habit_id) REFERENCES habits (user_id, id) ON DELETE CASCADE
);
CREATE INDEX habit_logs_user_day ON habit_logs (user_id, day);
SELECT app.track_updated_at('habit_logs');
SELECT app.enable_user_rls('habit_logs');

-- Shared catalog, the same for everyone, so no RLS. The rows come from `@ascend/domain` and are synced by
-- the migration command; names and details are i18n keys the web resolves.
CREATE TABLE habit_templates (
  key        varchar(60) PRIMARY KEY,
  kind       varchar(10) NOT NULL CHECK (kind IN ('build', 'quit', 'count', 'timed', 'weekly')),
  name_key   varchar(120) NOT NULL,
  detail_key varchar(120) NOT NULL,
  icon       varchar(40) NOT NULL,
  target     integer NOT NULL CHECK (target >= 1),
  unit       varchar(20),
  area_key   varchar(40) NOT NULL,
  xp         integer NOT NULL CHECK (xp BETWEEN 0 AND 100),
  position   integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Read-only at runtime: the catalog is written by the owner during migration.
REVOKE INSERT, UPDATE, DELETE ON habit_templates FROM ascend_app;
