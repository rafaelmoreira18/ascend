import { Client } from 'pg';
import { loadEnvFile } from '../src/config/app-config';
import { UNSCOPED_TABLES } from '../src/database/unscoped-tables';

/**
 * Tables of the public schema that are not isolated per user: any table outside the unscoped list that
 * lacks a `user_id`, RLS enabled, RLS forced, or the owner-only policy on reads and writes.
 */
async function findUnprotectedTables(client: Client): Promise<string[]> {
  const { rows } = await client.query<{ table_name: string }>(
    `SELECT c.relname AS table_name
     FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
       AND NOT (c.relname = ANY($1::text[]))
       AND NOT (
         EXISTS (
           SELECT 1 FROM pg_attribute a
           WHERE a.attrelid = c.oid AND a.attname = 'user_id' AND NOT a.attisdropped
         )
         AND c.relrowsecurity
         AND c.relforcerowsecurity
         AND EXISTS (
           SELECT 1 FROM pg_policy p
           WHERE p.polrelid = c.oid
             AND p.polcmd = '*'
             AND p.polpermissive
             AND pg_get_expr(p.polqual, p.polrelid) = '(user_id = app.current_user_id())'
             AND pg_get_expr(p.polwithcheck, p.polrelid) = '(user_id = app.current_user_id())'
         )
         -- A second permissive policy would widen access: the owner-only one must be the only one.
         AND (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid) = 1
       )
     ORDER BY 1`,
    [Object.keys(UNSCOPED_TABLES)],
  );
  return rows.map((row) => row.table_name);
}

describe('row level security coverage', () => {
  let owner: Client;

  beforeAll(async () => {
    loadEnvFile();
    owner = new Client({ connectionString: process.env.TEST_DATABASE_OWNER_URL });
    await owner.connect();
  });

  afterAll(async () => {
    await owner.end();
  });

  it('protects every table that is not listed as unscoped', async () => {
    expect(await findUnprotectedTables(owner)).toEqual([]);
  });

  it('has forced RLS on every table with a user_id column, except the listed identity tables', async () => {
    const { rows } = await owner.query<{ table_name: string; forced: boolean }>(
      `SELECT c.relname AS table_name, (c.relrowsecurity AND c.relforcerowsecurity) AS forced
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'user_id' AND NOT a.attisdropped
       WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
       ORDER BY 1`,
    );
    expect(rows.length).toBeGreaterThanOrEqual(15);
    const unforced = rows.filter((row) => !row.forced).map((row) => row.table_name);
    expect(unforced).toEqual(['sessions']);
    expect(UNSCOPED_TABLES).toHaveProperty('sessions');
  });

  it('detects a new table that forgot its policy', async () => {
    await owner.query('BEGIN');
    try {
      await owner.query('CREATE TABLE rls_probe_plain (id uuid PRIMARY KEY, user_id uuid NOT NULL)');
      await owner.query('CREATE TABLE rls_probe_unforced (id uuid PRIMARY KEY, user_id uuid NOT NULL)');
      await owner.query('ALTER TABLE rls_probe_unforced ENABLE ROW LEVEL SECURITY');
      await owner.query(
        `CREATE POLICY owner_only ON rls_probe_unforced
           USING (user_id = app.current_user_id()) WITH CHECK (user_id = app.current_user_id())`,
      );
      await owner.query('CREATE TABLE rls_probe_wide (id uuid PRIMARY KEY, user_id uuid NOT NULL)');
      await owner.query(`SELECT app.enable_user_rls('rls_probe_wide')`);
      await owner.query('CREATE POLICY everyone ON rls_probe_wide FOR SELECT USING (true)');
      await owner.query('CREATE TABLE rls_probe_ok (id uuid PRIMARY KEY, user_id uuid NOT NULL)');
      await owner.query(`SELECT app.enable_user_rls('rls_probe_ok')`);

      expect(await findUnprotectedTables(owner)).toEqual([
        'rls_probe_plain',
        'rls_probe_unforced',
        'rls_probe_wide',
      ]);
    } finally {
      await owner.query('ROLLBACK');
    }
  });

  it('lists only tables that exist as unscoped, each with a reason', async () => {
    const { rows } = await owner.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );
    const existing = new Set(rows.map((row) => row.table_name));
    for (const [table, reason] of Object.entries(UNSCOPED_TABLES)) {
      expect(existing.has(table)).toBe(true);
      expect(reason.length).toBeGreaterThan(20);
    }
  });

  it('runs the API as a role that owns nothing and cannot bypass RLS', async () => {
    const app = new Client({ connectionString: process.env.TEST_DATABASE_URL });
    await app.connect();
    try {
      const role = (
        await app.query(
          'SELECT rolsuper, rolbypassrls, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname = current_user',
        )
      ).rows[0];
      expect(role).toEqual({
        rolsuper: false,
        rolbypassrls: false,
        rolcreatedb: false,
        rolcreaterole: false,
      });

      const owned = await app.query(
        `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname IN ('public', 'app') AND pg_get_userbyid(c.relowner) = current_user`,
      );
      expect(owned.rows).toEqual([]);

      await expect(app.query('SELECT * FROM schema_migrations')).rejects.toMatchObject({ code: '42501' });
      await expect(app.query('CREATE TABLE sneaky (id int)')).rejects.toMatchObject({ code: '42501' });
      await expect(app.query('ALTER TABLE habits DISABLE ROW LEVEL SECURITY')).rejects.toMatchObject({
        code: '42501',
      });
      await expect(app.query(`DELETE FROM habit_templates`)).rejects.toMatchObject({ code: '42501' });
      expect(
        (await app.query('SELECT count(*)::int AS count FROM habit_templates')).rows[0].count,
      ).toBeGreaterThanOrEqual(20);
    } finally {
      await app.end();
    }
  });
});
