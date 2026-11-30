import { Client } from 'pg';
import { loadEnvFile } from '../../src/config/app-config';
import { setupDatabases } from '../../src/database/setup';

/**
 * Before the suite: make sure the test database exists and is migrated, then empty it. Truncating
 * `users` cascades to every user-owned table, so each run starts from the schema and the catalogs only.
 */
export default async function globalSetup(): Promise<void> {
  loadEnvFile();
  const ownerUrl = process.env.TEST_DATABASE_OWNER_URL;
  const appUrl = process.env.TEST_DATABASE_URL;
  if (!ownerUrl || !appUrl)
    throw new Error('TEST_DATABASE_OWNER_URL and TEST_DATABASE_URL are required for the e2e suite');
  if (!new URL(ownerUrl).pathname.includes('test')) {
    throw new Error('Refusing to run: the e2e database name must contain "test"');
  }

  await setupDatabases(process.env.DATABASE_ADMIN_URL || undefined, [{ ownerUrl, appUrl }]);

  const owner = new Client({ connectionString: ownerUrl });
  await owner.connect();
  try {
    await owner.query('TRUNCATE users, login_tokens CASCADE');
  } finally {
    await owner.end();
  }
}
