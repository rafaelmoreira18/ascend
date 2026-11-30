import { loadEnvFile } from '../config/app-config';
import type { BootstrapTarget } from './bootstrap';
import { setupDatabases } from './setup';

/**
 * `migrate`: creates the roles and databases when DATABASE_ADMIN_URL is set and they are missing, then
 * applies the pending migrations as the owner.
 *
 *   migrate          the application database (DATABASE_OWNER_URL)
 *   migrate --test   the e2e database too (TEST_DATABASE_OWNER_URL)
 */
async function main(): Promise<void> {
  loadEnvFile();
  const [command, ...flags] = process.argv.slice(2);
  if (command !== 'migrate') {
    console.error('usage: cli migrate [--test]');
    process.exit(2);
  }
  const env = process.env;
  if (!env.DATABASE_OWNER_URL || !env.DATABASE_URL) {
    throw new Error('DATABASE_OWNER_URL and DATABASE_URL are required');
  }
  const targets: BootstrapTarget[] = [{ ownerUrl: env.DATABASE_OWNER_URL, appUrl: env.DATABASE_URL }];
  if (flags.includes('--test')) {
    if (!env.TEST_DATABASE_OWNER_URL || !env.TEST_DATABASE_URL) {
      throw new Error('TEST_DATABASE_OWNER_URL and TEST_DATABASE_URL are required with --test');
    }
    targets.push({ ownerUrl: env.TEST_DATABASE_OWNER_URL, appUrl: env.TEST_DATABASE_URL });
  }

  const result = await setupDatabases(env.DATABASE_ADMIN_URL || undefined, targets);
  for (const item of result.created) console.log(`created ${item}`);
  for (const [database, files] of Object.entries(result.applied)) {
    console.log(files.length ? `${database}: applied ${files.join(', ')}` : `${database}: up to date`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
