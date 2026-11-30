-- Learn: how many people follow a show, kept on the shared catalog row.
--
-- The scheduled refresh of feeds runs without a user, and row level security hides every row of
-- `podcast_follows` from a connection that is nobody. Instead of opening a hole in that policy, the
-- catalog (which has no user data) carries the one fact the job needs: whether anyone follows the show.
-- The trigger also fires for the rows removed by ON DELETE CASCADE when an account is deleted.

ALTER TABLE podcast_shows
  ADD COLUMN follower_count integer NOT NULL DEFAULT 0 CHECK (follower_count >= 0);

CREATE FUNCTION app.count_show_followers() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.podcast_shows SET follower_count = follower_count + 1 WHERE id = NEW.show_id;
    RETURN NEW;
  END IF;
  UPDATE public.podcast_shows SET follower_count = greatest(follower_count - 1, 0) WHERE id = OLD.show_id;
  RETURN OLD;
END
$$;

REVOKE ALL ON FUNCTION app.count_show_followers() FROM PUBLIC;

CREATE TRIGGER count_show_followers
  AFTER INSERT OR DELETE ON podcast_follows
  FOR EACH ROW EXECUTE FUNCTION app.count_show_followers();

-- What the refresh job asks: followed shows, the ones read longest ago first.
CREATE INDEX podcast_shows_followed ON podcast_shows (episodes_fetched_at NULLS FIRST)
  WHERE follower_count > 0;
