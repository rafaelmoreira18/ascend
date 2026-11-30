-- Goals (a measurable result and a purpose) and their tasks.

CREATE TABLE goals (
  id            uuid PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  life_area_id  uuid,
  title         varchar(120) NOT NULL,
  result        varchar(500) NOT NULL,
  purpose       varchar(1000) NOT NULL,
  target_date   date,
  status        varchar(10) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'achieved', 'archived')),
  achieved_at   timestamptz,
  image_file_id uuid,
  position      integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, id),
  CONSTRAINT goals_achieved_shape CHECK ((status = 'achieved') = (achieved_at IS NOT NULL)),
  FOREIGN KEY (user_id, life_area_id) REFERENCES life_areas (user_id, id) ON DELETE SET NULL (life_area_id),
  FOREIGN KEY (user_id, image_file_id) REFERENCES files (user_id, id) ON DELETE SET NULL (image_file_id)
);
CREATE INDEX goals_user_status ON goals (user_id, status, position);
SELECT app.track_updated_at('goals');
SELECT app.enable_user_rls('goals');

CREATE TABLE goal_tasks (
  id         uuid PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  goal_id    uuid NOT NULL,
  title      varchar(200) NOT NULL,
  due_on     date,
  done_at    timestamptz,
  -- The user's day the task was completed on, which is the day its XP belongs to.
  done_on    date,
  position   integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, id),
  CONSTRAINT goal_tasks_done_shape CHECK ((done_at IS NULL) = (done_on IS NULL)),
  FOREIGN KEY (user_id, goal_id) REFERENCES goals (user_id, id) ON DELETE CASCADE
);
CREATE INDEX goal_tasks_user_due ON goal_tasks (user_id, due_on) WHERE done_at IS NULL;
CREATE INDEX goal_tasks_user_done ON goal_tasks (user_id, done_on) WHERE done_on IS NOT NULL;
CREATE INDEX goal_tasks_user_goal ON goal_tasks (user_id, goal_id, position);
SELECT app.track_updated_at('goal_tasks');
SELECT app.enable_user_rls('goal_tasks');
