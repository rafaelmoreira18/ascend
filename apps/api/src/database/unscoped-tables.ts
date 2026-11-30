/**
 * Tables without row level security, each with the reason. Every other table must have `user_id`, RLS
 * enabled and forced, and the owner-only policy: `test/rls-coverage.e2e-spec.ts` fails otherwise, and it
 * also fails when a name here no longer matches a table.
 */
export const UNSCOPED_TABLES: Readonly<Record<string, string>> = {
  users:
    'Identity: looked up before a user is known (sign-in, session check); touched only by the auth module',
  sessions: 'Identity: resolved from the cookie before a user is known; touched only by the auth module',
  login_tokens: 'Identity: consumed by people who are not signed in yet; touched only by the auth module',
  habit_templates: 'Shared catalog, read-only at runtime, the same for every user',
  podcast_shows: 'Shared cache of public podcast metadata',
  podcast_episodes: 'Shared cache of public podcast metadata',
  schema_migrations: 'Bookkeeping of the migration runner; the runtime role has no access to it',
};
