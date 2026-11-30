import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { DataSource, EntityManager, QueryRunner } from 'typeorm';
import { AppConfig } from '../config/app-config';
import { createDataSource } from './data-source';

/**
 * The only way the application talks to PostgreSQL.
 *
 * `query`, `one` and `execute` run in the transaction of the current request (or of `transaction`), where
 * `app.user_id` is set and row level security scopes every statement to that user. `unscoped` runs on a
 * pooled connection with no user: RLS hides every user-owned row from it, so it only serves the identity
 * and catalog tables listed in `unscoped-tables.ts`.
 */
@Injectable()
export class Db implements OnModuleInit, OnModuleDestroy {
  readonly dataSource: DataSource;
  private readonly context = new AsyncLocalStorage<EntityManager>();

  constructor(private readonly config: AppConfig) {
    this.dataSource = createDataSource(config.databaseUrl, config.databasePoolSize);
  }

  async onModuleInit(): Promise<void> {
    if (!this.config.offline) await this.dataSource.initialize();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.dataSource.isInitialized) await this.dataSource.destroy();
  }

  /** Rows of a statement executed in the current transaction. */
  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    return run<T>(this.runner(), sql, params).then((result) => result.rows);
  }

  /** First row, or undefined. */
  async one<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
    return (await this.query<T>(sql, params))[0];
  }

  /** Number of rows a statement changed. */
  async execute(sql: string, params: unknown[] = []): Promise<number> {
    return run(this.runner(), sql, params).then((result) => result.affected);
  }

  /** Makes the rest of the transaction act as `userId`. Only account creation and sign-in need it. */
  async actAs(userId: string): Promise<void> {
    await this.query(`SELECT set_config('app.user_id', $1, true)`, [userId]);
  }

  /** Runs `work` in one transaction scoped to `userId` (or to nobody), committing when it resolves. */
  async transaction<T>(userId: string | null, work: () => Promise<T>): Promise<T> {
    if (this.context.getStore()) throw new Error('A transaction is already open in this context');
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    try {
      await runner.startTransaction();
      await runner.query(`SELECT set_config('app.user_id', $1, true)`, [userId ?? '']);
      const result = await this.context.run(runner.manager, work);
      await runner.commitTransaction();
      return result;
    } catch (error) {
      if (runner.isTransactionActive) await runner.rollbackTransaction().catch(() => undefined);
      throw error;
    } finally {
      await runner.release();
    }
  }

  /** A statement outside any transaction and without a user. */
  async unscoped<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const runner = this.dataSource.createQueryRunner();
    try {
      return (await run<T>(runner, sql, params)).rows;
    } finally {
      await runner.release();
    }
  }

  async unscopedExecute(sql: string, params: unknown[] = []): Promise<number> {
    const runner = this.dataSource.createQueryRunner();
    try {
      return (await run(runner, sql, params)).affected;
    } finally {
      await runner.release();
    }
  }

  private runner(): QueryRunner {
    const runner = this.context.getStore()?.queryRunner;
    if (!runner) throw new Error('No transaction in this context: use Db.transaction or Db.unscoped');
    return runner;
  }
}

async function run<T>(
  runner: QueryRunner,
  sql: string,
  params: unknown[],
): Promise<{ rows: T[]; affected: number }> {
  // The structured result is the only form that separates rows from the affected count for every command.
  const result = (await runner.query(sql, params, true)) as { records?: T[]; affected?: number };
  return { rows: result.records ?? [], affected: result.affected ?? 0 };
}
