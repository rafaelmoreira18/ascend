import fs from 'node:fs';
import path from 'node:path';

export type MailDriver = 'smtp' | 'ses' | 'memory' | 'log';

/** Everything the API reads from the environment, parsed once at start-up. */
export class AppConfig {
  env: 'development' | 'test' | 'production';
  port: number;
  /** Public origin of the web app; magic links point to it. */
  webOrigin: string;
  /** Connection of the runtime role (`ascend_app`): no ownership, no BYPASSRLS. */
  databaseUrl: string;
  databasePoolSize: number;
  sessionTtlDays: number;
  guestTtlHours: number;
  cookieSecure: boolean;
  /** Proxies in front of the API whose `X-Forwarded-For` entry is trusted (rate limits are per IP). */
  trustProxy: number;
  /** Shared secret the CDN sends as `X-Origin-Verify`; when set, requests without it are refused. */
  originVerifySecret: string | null;
  /** Path of the web route that receives `#token=...` and posts it to the consume endpoint. */
  magicLinkPath: string;
  mail: {
    driver: MailDriver;
    from: string;
    smtpHost: string;
    smtpPort: number;
    smtpUser: string | null;
    smtpPassword: string | null;
    sesRegion: string | null;
  };
  throttle: {
    /** Ceiling of requests per IP per minute, all routes together. */
    globalPerMinute: number;
    demoPerHour: number;
    magicLinkPerHour: number;
  };
  /** Builds the OpenAPI document without opening a database connection or starting schedules. */
  offline: boolean;
}

function integer(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a non-negative integer`);
  return value;
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV === 'production' || env.NODE_ENV === 'test' ? env.NODE_ENV : 'development';
  const offline = env.ASCEND_OFFLINE === '1';
  const driver = (env.MAIL_DRIVER ?? 'smtp') as MailDriver;
  if (!['smtp', 'ses', 'memory', 'log'].includes(driver)) throw new Error(`Unknown MAIL_DRIVER: ${driver}`);

  return {
    env: nodeEnv,
    port: integer(env, 'API_PORT', 3200),
    webOrigin: (env.WEB_ORIGIN ?? 'http://localhost:4400').replace(/\/+$/, ''),
    databaseUrl: offline ? (env.DATABASE_URL ?? '') : required(env, 'DATABASE_URL'),
    databasePoolSize: integer(env, 'DATABASE_POOL_SIZE', 10),
    sessionTtlDays: integer(env, 'SESSION_TTL_DAYS', 30),
    guestTtlHours: integer(env, 'GUEST_TTL_HOURS', 24),
    cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : nodeEnv === 'production',
    trustProxy: integer(env, 'TRUST_PROXY_HOPS', 0),
    originVerifySecret: env.ORIGIN_VERIFY_SECRET || null,
    magicLinkPath: env.MAGIC_LINK_PATH ?? '/auth/link',
    mail: {
      driver,
      from: env.MAIL_FROM ?? 'Ascend <no-reply@ascend.local>',
      smtpHost: env.SMTP_HOST ?? 'localhost',
      smtpPort: integer(env, 'SMTP_PORT', 1045),
      smtpUser: env.SMTP_USER || null,
      smtpPassword: env.SMTP_PASSWORD || null,
      sesRegion: env.SES_REGION || env.AWS_REGION || null,
    },
    throttle: {
      globalPerMinute: integer(env, 'THROTTLE_GLOBAL_PER_MINUTE', 300),
      demoPerHour: integer(env, 'THROTTLE_DEMO_PER_HOUR', 10),
      magicLinkPerHour: integer(env, 'THROTTLE_MAGIC_LINK_PER_HOUR', 10),
    },
    offline,
  };
}

/**
 * Loads the repository's `.env` when it exists (local development and tests). Variables that are already
 * set win, so a deployment never depends on a file.
 */
export function loadEnvFile(): void {
  const file = path.resolve(__dirname, '../../../../.env');
  if (fs.existsSync(file)) process.loadEnvFile(file);
}
