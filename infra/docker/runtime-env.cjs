'use strict';
/**
 * Preloaded by every `node` process of the API image (NODE_OPTIONS=--require, see apps/api/Dockerfile).
 *
 * The API reads whole connection URLs (`DATABASE_URL`, `DATABASE_OWNER_URL`, `DATABASE_ADMIN_URL`), as
 * in `.env.example`. ECS can inject a secret into a variable but cannot interpolate it into a larger
 * string, so the task definitions pass the parts and this file assembles the URLs before the application
 * code loads. A URL that is already set always wins, which keeps the image usable with plain `docker run`.
 *
 *   DATABASE_HOST, DATABASE_PORT, DATABASE_NAME, DATABASE_SSLMODE     shared by the three URLs
 *   DATABASE_USER        + DATABASE_PASSWORD         ->  DATABASE_URL
 *   DATABASE_OWNER_USER  + DATABASE_OWNER_PASSWORD   ->  DATABASE_OWNER_URL
 *   DATABASE_ADMIN_USER  + DATABASE_ADMIN_PASSWORD   ->  DATABASE_ADMIN_URL
 *
 * The administrator connects to the maintenance database (DATABASE_ADMIN_NAME, `postgres` by default),
 * because the application database does not exist before the first migration run creates it.
 */

const CREDENTIALS = [
  { prefix: 'DATABASE', target: 'DATABASE_URL', database: (env) => env.DATABASE_NAME },
  { prefix: 'DATABASE_OWNER', target: 'DATABASE_OWNER_URL', database: (env) => env.DATABASE_NAME },
  {
    prefix: 'DATABASE_ADMIN',
    target: 'DATABASE_ADMIN_URL',
    database: (env) => env.DATABASE_ADMIN_NAME || 'postgres',
  },
];

function composeDatabaseUrls(env) {
  for (const { prefix, target, database } of CREDENTIALS) {
    const user = env[`${prefix}_USER`];
    const password = env[`${prefix}_PASSWORD`];
    if (env[target] || !user || !password) continue;

    const host = env.DATABASE_HOST;
    const name = database(env);
    if (!host) throw new Error(`${target}: DATABASE_HOST is required to compose the connection URL`);
    if (!name) throw new Error(`${target}: DATABASE_NAME is required to compose the connection URL`);

    const url = new URL('postgres://placeholder');
    url.hostname = host;
    url.port = env.DATABASE_PORT || '5432';
    // The setters percent-encode, so a password with reserved characters cannot break the URL.
    url.username = user;
    url.password = password;
    url.pathname = `/${name}`;
    if (env.DATABASE_SSLMODE) url.searchParams.set('sslmode', env.DATABASE_SSLMODE);

    env[target] = url.toString();
    // The password now lives in the URL only; no reason to keep a second copy around.
    delete env[`${prefix}_PASSWORD`];
  }

  // Clients that are configured with discrete options instead of the URL still negotiate TLS.
  if (env.DATABASE_SSLMODE && !env.PGSSLMODE) env.PGSSLMODE = env.DATABASE_SSLMODE;
  return env;
}

module.exports = { composeDatabaseUrls };

composeDatabaseUrls(process.env);
