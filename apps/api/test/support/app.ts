import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Day } from '@ascend/domain';
import { dayOf } from '@ascend/domain';
import { Client } from 'pg';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import { AppModule } from '../../src/app.module';
import { configureApp, mountSwagger } from '../../src/app.setup';
import { loadEnvFile } from '../../src/config/app-config';
import { MemoryMailer } from '../../src/modules/mail/drivers';
import { Mailer } from '../../src/modules/mail/mailer';

export const API = '/api/v1';
export const TIMEZONE = 'America/Sao_Paulo';

export interface TestApp {
  app: INestApplication;
  mailer: MemoryMailer;
  close(): Promise<void>;
}

/** Boots the real application against `ascend_test`, with mail kept in memory and generous rate limits. */
export async function createTestApp(
  overrides: Record<string, string> = {},
  options: { swagger?: boolean } = {},
): Promise<TestApp> {
  loadEnvFile();
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: process.env.TEST_DATABASE_URL,
    MAIL_DRIVER: 'memory',
    THROTTLE_GLOBAL_PER_MINUTE: '100000',
    THROTTLE_DEMO_PER_HOUR: '100000',
    THROTTLE_MAGIC_LINK_PER_HOUR: '100000',
    ...overrides,
  });
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: ['error'] });
  configureApp(app);
  // Where the server mounts it (`main.ts`): after `configureApp`, before the routes are registered.
  if (options.swagger) mountSwagger(app);
  await app.init();
  return { app, mailer: app.get(Mailer) as MemoryMailer, close: () => app.close() };
}

/** A browser: keeps cookies between requests and sends the CSRF header on every one of them. */
export function browser(app: INestApplication): TestAgent {
  return request.agent(app.getHttpServer()).set('X-Requested-With', 'ascend');
}

export interface Me {
  id: string;
  kind: 'guest' | 'member';
  email: string | null;
  displayName: string;
  locale: string;
  timezone: string;
  theme: string;
  soundEnabled: boolean;
  expiresAt: string | null;
  onboarded: boolean;
  progress: {
    xp: number;
    level: number;
    title: string;
    levelXp: number;
    levelSize: number;
    fraction: number;
  };
}

export interface Signed {
  agent: TestAgent;
  me: Me;
}

export async function startDemo(test: TestApp, locale = 'en', timezone = TIMEZONE): Promise<Signed> {
  const agent = browser(test.app);
  const response = await agent.post(`${API}/auth/demo`).send({ timezone, locale }).expect(201);
  return { agent, me: response.body as Me };
}

/** The token of the last sign-in link sent to an address, read from the captured mail. */
export function lastLinkToken(test: TestApp, email: string): string {
  const message = test.mailer.outbox.filter((mail) => mail.to === email).at(-1);
  const token = message?.text.match(/#token=([\w-]+)/)?.[1];
  if (!token) throw new Error(`No sign-in link was sent to ${email}`);
  return token;
}

let sequence = 0;
export function uniqueEmail(prefix = 'user'): string {
  sequence += 1;
  return `${prefix}.${process.pid}.${Date.now()}.${sequence}@example.com`;
}

/** A new member, signed in through the whole magic-link flow. */
export async function signUp(
  test: TestApp,
  email = uniqueEmail(),
  agent = browser(test.app),
): Promise<Signed> {
  await agent.post(`${API}/auth/magic-link`).send({ email }).expect(202);
  const response = await agent
    .post(`${API}/auth/magic-link/consume`)
    .send({ token: lastLinkToken(test, email), timezone: TIMEZONE, locale: 'en' })
    .expect(200);
  return { agent, me: response.body as Me };
}

export function today(timezone = TIMEZONE): Day {
  return dayOf(new Date(), timezone);
}

async function withClient<T>(url: string | undefined, work: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

/** A statement as the schema owner. Row level security applies to the owner too: use it for identity tables. */
export function asOwner<T extends Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  return withClient(
    process.env.TEST_DATABASE_OWNER_URL,
    async (client) => (await client.query(sql, params)).rows as T[],
  );
}

/**
 * Statements as the runtime role, the way the API runs them: one transaction with `app.user_id` set to
 * `userId` (or left unset). The transaction is rolled back, so nothing a test tries here is kept.
 */
export function asRuntimeRole<T>(userId: string | null, work: (client: Client) => Promise<T>): Promise<T> {
  return withClient(process.env.TEST_DATABASE_URL, async (client) => {
    await client.query('BEGIN');
    try {
      if (userId) await client.query(`SELECT set_config('app.user_id', $1, true)`, [userId]);
      return await work(client);
    } finally {
      await client.query('ROLLBACK');
    }
  });
}
