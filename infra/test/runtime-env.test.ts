import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

type Env = Record<string, string | undefined>;
const { composeDatabaseUrls } = createRequire(__filename)('../docker/runtime-env.cjs') as {
  composeDatabaseUrls: (env: Env) => Env;
};

const parts = { DATABASE_HOST: 'db.internal', DATABASE_PORT: '5432', DATABASE_NAME: 'ascend' };

describe('connection URLs composed inside the image', () => {
  it('builds DATABASE_URL from the parts ECS injects', () => {
    const env = composeDatabaseUrls({ ...parts, DATABASE_USER: 'ascend_app', DATABASE_PASSWORD: 'secret' });
    expect(env.DATABASE_URL).toBe('postgres://ascend_app:secret@db.internal:5432/ascend');
  });

  it('builds the owner and admin URLs only when their passwords are present', () => {
    const api = composeDatabaseUrls({ ...parts, DATABASE_USER: 'ascend_app', DATABASE_PASSWORD: 'a' });
    expect(api.DATABASE_OWNER_URL).toBeUndefined();
    expect(api.DATABASE_ADMIN_URL).toBeUndefined();

    const migrate = composeDatabaseUrls({
      ...parts,
      DATABASE_USER: 'ascend_app',
      DATABASE_PASSWORD: 'a',
      DATABASE_OWNER_USER: 'ascend_owner',
      DATABASE_OWNER_PASSWORD: 'o',
      DATABASE_ADMIN_USER: 'ascend_admin',
      DATABASE_ADMIN_PASSWORD: 'm',
    });
    expect(migrate.DATABASE_OWNER_URL).toBe('postgres://ascend_owner:o@db.internal:5432/ascend');
    expect(migrate.DATABASE_ADMIN_URL).toBe('postgres://ascend_admin:m@db.internal:5432/postgres');
  });

  it('percent-encodes a password with reserved characters', () => {
    const env = composeDatabaseUrls({
      ...parts,
      DATABASE_USER: 'ascend_admin',
      DATABASE_PASSWORD: 'p@s/s:w#rd?',
    });
    const url = new URL(env.DATABASE_URL!);
    expect(decodeURIComponent(url.password)).toBe('p@s/s:w#rd?');
    expect(url.hostname).toBe('db.internal');
    expect(url.pathname).toBe('/ascend');
  });

  it('asks for a verified TLS connection when told to', () => {
    const env = composeDatabaseUrls({
      ...parts,
      DATABASE_USER: 'ascend_app',
      DATABASE_PASSWORD: 'secret',
      DATABASE_SSLMODE: 'verify-full',
    });
    expect(env.DATABASE_URL).toMatch(/\?sslmode=verify-full$/);
    expect(env.PGSSLMODE).toBe('verify-full');
  });

  it('never overrides a URL that is already set', () => {
    const env = composeDatabaseUrls({
      ...parts,
      DATABASE_URL: 'postgres://explicit',
      DATABASE_USER: 'ascend_app',
      DATABASE_PASSWORD: 'secret',
    });
    expect(env.DATABASE_URL).toBe('postgres://explicit');
  });

  it('drops the separate password once it is inside the URL', () => {
    const env = composeDatabaseUrls({ ...parts, DATABASE_USER: 'ascend_app', DATABASE_PASSWORD: 'secret' });
    expect(env.DATABASE_PASSWORD).toBeUndefined();
  });

  it('fails loudly when the host or the database name is missing', () => {
    const credentials = { DATABASE_USER: 'ascend_app', DATABASE_PASSWORD: 'secret' };
    expect(() => composeDatabaseUrls({ ...credentials, DATABASE_NAME: 'ascend' })).toThrow(/DATABASE_HOST/);
    expect(() => composeDatabaseUrls({ ...credentials, DATABASE_HOST: 'db.internal' })).toThrow(
      /DATABASE_NAME/,
    );
  });

  it('does nothing without credentials, as in local development', () => {
    expect(composeDatabaseUrls({ NODE_ENV: 'development' })).toEqual({ NODE_ENV: 'development' });
  });
});
