import fs from 'node:fs';
import path from 'node:path';
import type { QueryRunner } from 'typeorm';
import { createDataSource } from './data-source';

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');
const FILE_PATTERN = /^\d{4}_[a-z0-9_]+\.sql$/;
/** Arbitrary constant: two migration runs against the same database wait for each other. */
const ADVISORY_LOCK = 4_815_162_342;

export function listMigrations(dir: string = MIGRATIONS_DIR): string[] {
  const files = fs.readdirSync(dir).filter((file) => file.endsWith('.sql'));
  const invalid = files.filter((file) => !FILE_PATTERN.test(file));
  if (invalid.length)
    throw new Error(`Migration files must be named NNNN_description.sql: ${invalid.join(', ')}`);
  return files.sort();
}

export type CatalogSync = (runner: QueryRunner) => Promise<void>;

/**
 * Applies the pending SQL files in order, as the owner, each in its own transaction, and records them in
 * `schema_migrations`. A file that was applied is never run again, which is why files are never edited
 * after they are merged. `syncCatalogs` then refreshes the shared catalogs that live in code.
 */
export async function migrate(ownerUrl: string, syncCatalogs?: CatalogSync): Promise<string[]> {
  const dataSource = createDataSource(ownerUrl, 1);
  await dataSource.initialize();
  const runner = dataSource.createQueryRunner();
  const applied: string[] = [];
  try {
    await runner.connect();
    await runner.query('SELECT pg_advisory_lock($1)', [ADVISORY_LOCK]);
    await runner.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name varchar(200) PRIMARY KEY,
         applied_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
    const done = new Set(
      ((await runner.query('SELECT name FROM schema_migrations')) as Array<{ name: string }>).map(
        (row) => row.name,
      ),
    );
    for (const file of listMigrations()) {
      if (done.has(file)) continue;
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      await runner.startTransaction();
      try {
        // No parameters: the simple protocol runs every statement of the file.
        await runner.query(sql);
        await runner.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await runner.commitTransaction();
      } catch (error) {
        await runner.rollbackTransaction();
        throw new Error(`Migration ${file} failed: ${(error as Error).message}`, { cause: error });
      }
      applied.push(file);
    }
    if (syncCatalogs) {
      await runner.startTransaction();
      try {
        await syncCatalogs(runner);
        await runner.commitTransaction();
      } catch (error) {
        await runner.rollbackTransaction();
        throw error;
      }
    }
    await runner.query('SELECT pg_advisory_unlock($1)', [ADVISORY_LOCK]);
  } finally {
    await runner.release();
    await dataSource.destroy();
  }
  return applied;
}
