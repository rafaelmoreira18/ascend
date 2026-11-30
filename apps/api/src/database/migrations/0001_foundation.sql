-- Foundation: extensions, the `app` helper schema, and the grants of the runtime role.
-- Runs as ascend_owner. The runtime role (ascend_app) only ever receives DML rights.

CREATE EXTENSION IF NOT EXISTS citext;

CREATE SCHEMA app;

-- The user of the current request. The API sets `app.user_id` with set_config(..., true) at the start of
-- each transaction; outside of one (or on a public route) it is empty and this returns NULL, which makes
-- every row level security policy evaluate to "no rows".
CREATE FUNCTION app.current_user_id() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;

CREATE FUNCTION app.touch_updated_at() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END
$$;

-- Keeps `updated_at` honest without relying on every UPDATE statement to remember it.
CREATE FUNCTION app.track_updated_at(target regclass) RETURNS void
  LANGUAGE plpgsql
  AS $$
BEGIN
  EXECUTE format(
    'CREATE TRIGGER touch_updated_at BEFORE UPDATE ON %s FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at()',
    target
  );
END
$$;

-- The one way a user-owned table gets its isolation: RLS enabled and forced (the owner obeys it too) and
-- a single policy that only lets a row be seen or written by the user it belongs to.
CREATE FUNCTION app.enable_user_rls(target regclass) RETURNS void
  LANGUAGE plpgsql
  AS $$
BEGIN
  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', target);
  EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', target);
  EXECUTE format(
    'CREATE POLICY owner_only ON %s USING (user_id = app.current_user_id()) WITH CHECK (user_id = app.current_user_id())',
    target
  );
END
$$;

REVOKE ALL ON SCHEMA app FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app FROM PUBLIC;
GRANT USAGE ON SCHEMA app TO ascend_app;
GRANT EXECUTE ON FUNCTION app.current_user_id() TO ascend_app;

GRANT USAGE ON SCHEMA public TO ascend_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ascend_app;

-- Created by the migration runner before the default privileges above existed; keep it private anyway.
REVOKE ALL ON TABLE schema_migrations FROM ascend_app;
