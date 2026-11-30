-- Vision board: images attached to a goal or loose, shown during the morning session.

CREATE TABLE vision_items (
  id         uuid PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  file_id    uuid NOT NULL,
  goal_id    uuid,
  caption    varchar(200) NOT NULL DEFAULT '',
  position   integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (user_id, file_id) REFERENCES files (user_id, id) ON DELETE CASCADE,
  FOREIGN KEY (user_id, goal_id) REFERENCES goals (user_id, id) ON DELETE SET NULL (goal_id)
);
CREATE INDEX vision_items_user_position ON vision_items (user_id, position);
CREATE INDEX vision_items_user_goal ON vision_items (user_id, goal_id) WHERE goal_id IS NOT NULL;
SELECT app.track_updated_at('vision_items');
SELECT app.enable_user_rls('vision_items');
