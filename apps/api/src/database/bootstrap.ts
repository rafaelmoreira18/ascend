import { Client } from 'pg';

export interface BootstrapTarget {
  /** Connection string of the owner on the database to create (role, password and database name). */
  ownerUrl: string;
  /** Connection string of the runtime role on the same database. */
  appUrl: string;
}

interface RoleSpec {
  name: string;
  password: string;
}

function roleOf(url: string): RoleSpec {
  const parsed = new URL(url);
  return { name: decodeURIComponent(parsed.username), password: decodeURIComponent(parsed.password) };
}

function databaseOf(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
}

const ident = (name: string) => `"${name.replace(/"/g, '""')}"`;
const literal = (value: string) => `'${value.replace(/'/g, "''")}'`;

async function withClient<T>(url: string, work: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

/**
 * Creates what a fresh server lacks, using the administrator connection: the owner role, the runtime
 * role and each database (owned by the owner, with the runtime role only allowed to connect). Safe to run
 * every time: an existing role only has its password aligned with the connection string, and an existing
 * database only changes owner if needed.
 *
 * Role and database names come from our own connection strings and DDL cannot take bound parameters, so
 * they are quoted as identifiers and literals here.
 */
export async function bootstrapDatabases(adminUrl: string, targets: BootstrapTarget[]): Promise<string[]> {
  const created: string[] = [];
  const first = targets[0];
  if (!first) return created;
  const owner = roleOf(first.ownerUrl);
  const app = roleOf(first.appUrl);

  await withClient(adminUrl, async (admin) => {
    for (const [role, options] of [
      [owner, 'LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS'],
      [app, 'LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT'],
    ] as const) {
      const exists = await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role.name]);
      if (exists.rowCount) {
        // The connection strings are the source of truth: a rotated password reaches the role here.
        await admin.query(`ALTER ROLE ${ident(role.name)} PASSWORD ${literal(role.password)}`);
        continue;
      }
      await admin.query(`CREATE ROLE ${ident(role.name)} ${options} PASSWORD ${literal(role.password)}`);
      created.push(`role ${role.name}`);
    }

    // A managed server's administrator is not a superuser: it must be a member of the owner role to
    // create a database on its behalf.
    const me = await admin.query<{ rolsuper: boolean }>(
      'SELECT rolsuper FROM pg_roles WHERE rolname = current_user',
    );
    if (!me.rows[0]?.rolsuper) await admin.query(`GRANT ${ident(owner.name)} TO CURRENT_USER`);

    for (const target of targets) {
      const database = databaseOf(target.ownerUrl);
      const existing = await admin.query<{ owner: string }>(
        'SELECT pg_get_userbyid(datdba) AS owner FROM pg_database WHERE datname = $1',
        [database],
      );
      if (!existing.rowCount) {
        await admin.query(`CREATE DATABASE ${ident(database)} OWNER ${ident(owner.name)}`);
        created.push(`database ${database}`);
      } else if (existing.rows[0]?.owner !== owner.name) {
        // The container creates its default database owned by the administrator: hand it over, so that
        // migrations run as the owner role and nothing in the schema belongs to a superuser.
        await admin.query(`ALTER DATABASE ${ident(database)} OWNER TO ${ident(owner.name)}`);
        created.push(`ownership of database ${database}`);
      }
      await admin.query(`REVOKE ALL ON DATABASE ${ident(database)} FROM PUBLIC`);
      await admin.query(`GRANT CONNECT ON DATABASE ${ident(database)} TO ${ident(app.name)}`);
    }
  });

  for (const target of targets) {
    const url = new URL(adminUrl);
    url.pathname = `/${encodeURIComponent(databaseOf(target.ownerUrl))}`;
    // citext is a trusted extension, but creating it here spares the owner from needing the right.
    await withClient(url.toString(), (client) => client.query('CREATE EXTENSION IF NOT EXISTS citext'));
  }
  return created;
}
