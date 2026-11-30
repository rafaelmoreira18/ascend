import { syncHabitTemplates } from '../modules/habits/habit-templates.catalog';
import type { BootstrapTarget } from './bootstrap';
import { bootstrapDatabases } from './bootstrap';
import { migrate } from './migrator';

export interface SetupResult {
  created: string[];
  applied: Record<string, string[]>;
}

/**
 * Brings databases to the current schema: creates roles and databases when an administrator connection
 * is available (a fresh server), then migrates each target as the owner and syncs the shared catalogs.
 */
export async function setupDatabases(
  adminUrl: string | undefined,
  targets: BootstrapTarget[],
): Promise<SetupResult> {
  const created = adminUrl ? await bootstrapDatabases(adminUrl, targets) : [];
  const applied: Record<string, string[]> = {};
  for (const target of targets) {
    applied[new URL(target.ownerUrl).pathname.slice(1)] = await migrate(target.ownerUrl, syncHabitTemplates);
  }
  return { created, applied };
}
