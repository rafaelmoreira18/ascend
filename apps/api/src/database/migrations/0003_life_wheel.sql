-- Life Wheel: the user's life areas and the periodic assessments of each one.
--
-- Every user-owned table has UNIQUE (user_id, id) so that children can reference (user_id, id): a foreign
-- key check bypasses row level security, and the composite key is what stops a row of one user from
-- pointing at a row of another.

CREATE TABLE life_areas (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  key         varchar(40) NOT NULL,
  name        varchar(60) NOT NULL,
  color       varchar(20) NOT NULL CHECK (color IN (
                'teal', 'sky', 'violet', 'amber', 'rose', 'lime', 'orange', 'cyan', 'fuchsia', 'emerald', 'indigo')),
  icon        varchar(40) NOT NULL,
  position    integer NOT NULL DEFAULT 0,
  archived_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, key),
  UNIQUE (user_id, id)
);
CREATE INDEX life_areas_user_position ON life_areas (user_id, position);
SELECT app.track_updated_at('life_areas');
SELECT app.enable_user_rls('life_areas');

CREATE TABLE wheel_assessments (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  assessed_on date NOT NULL,
  note        varchar(2000),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, assessed_on),
  UNIQUE (user_id, id)
);
SELECT app.track_updated_at('wheel_assessments');
SELECT app.enable_user_rls('wheel_assessments');

CREATE TABLE wheel_scores (
  assessment_id uuid NOT NULL,
  life_area_id  uuid NOT NULL,
  user_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  score         smallint NOT NULL CHECK (score BETWEEN 0 AND 10),
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (assessment_id, life_area_id),
  FOREIGN KEY (user_id, assessment_id) REFERENCES wheel_assessments (user_id, id) ON DELETE CASCADE,
  FOREIGN KEY (user_id, life_area_id) REFERENCES life_areas (user_id, id) ON DELETE CASCADE
);
CREATE INDEX wheel_scores_user_area ON wheel_scores (user_id, life_area_id);
SELECT app.enable_user_rls('wheel_scores');
