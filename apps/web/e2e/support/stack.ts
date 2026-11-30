import type { ChildProcess } from 'node:child_process';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startEdge } from './edge';

/**
 * Global setup of the browser suite: boots the real stack on free ports and tears it down.
 *
 *   PostgreSQL (docker compose)  database `ascend_test_web`, migrated here as the owner
 *   API                          the source tree through ts-node, as the runtime role, mail to Mailpit
 *   edge                         `support/edge.ts` serving a production build of the web, proxying `/api`
 *
 * The API runs the way it does in AWS: it only accepts requests that carry the origin secret (so every
 * request of the suite proves the edge forwards it) and takes the client address from one trusted proxy.
 * Nothing touches ports 3200 or 4400, so a developer's own servers keep running.
 *
 * Needs `npm run db:up`. Environment:
 *   E2E_WEB_DIST   an existing production build to serve instead of building one
 *   E2E_DATABASE   database name (default `ascend_test_web`; must contain "test")
 */
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const repo = path.resolve(web, '../..');
const api = path.join(repo, 'apps/api');

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as net.AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}

function readEnvFile(): Record<string, string> {
  const file = [path.join(repo, '.env'), path.join(repo, '.env.example')].find((candidate) =>
    fs.existsSync(candidate),
  );
  const values: Record<string, string> = {};
  if (!file) return values;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const match = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (match?.[1]) values[match[1]] = match[2] ?? '';
  }
  return values;
}

function onDatabase(url: string | undefined, database: string, name: string): string {
  if (!url) throw new Error(`${name} is missing from .env (copy .env.example)`);
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

/** Runs a command to the end; its output is shown only when it fails. */
function run(command: string, args: string[], cwd: string, env: NodeJS.ProcessEnv): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`${command} ${args.join(' ')} exited with ${code}\n${output.slice(-4000)}`)),
    );
  });
}

async function waitForHealth(
  url: string,
  headers: Record<string, string>,
  server: ChildProcess,
  log: () => string,
) {
  for (let attempt = 0; attempt < 180; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`The API exited while starting\n${log().slice(-4000)}`);
    try {
      if ((await fetch(url, { headers })).ok) return;
    } catch {
      /* not listening yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`The API did not answer at ${url}\n${log().slice(-4000)}`);
}

export default async function globalSetup(): Promise<() => Promise<void>> {
  const file = readEnvFile();
  const setting = (name: string) => process.env[name] ?? file[name];
  const database = process.env.E2E_DATABASE ?? 'ascend_test_web';
  if (!database.includes('test'))
    throw new Error('Refusing to run: the e2e database name must contain "test"');

  const ownerUrl = onDatabase(setting('TEST_DATABASE_OWNER_URL'), database, 'TEST_DATABASE_OWNER_URL');
  const appUrl = onDatabase(setting('TEST_DATABASE_URL'), database, 'TEST_DATABASE_URL');
  const [apiPort, edgePort] = [await freePort(), await freePort()];
  const origin = `http://127.0.0.1:${edgePort}`;
  const originVerifySecret = randomBytes(24).toString('hex');
  const uploads = fs.mkdtempSync(path.join(os.tmpdir(), 'ascend-e2e-uploads-'));
  const bin = (name: string) => path.join(repo, 'node_modules/.bin', name);

  // The API's own migration command creates the database when it is missing and brings it to the schema.
  const base: NodeJS.ProcessEnv = { ...process.env, DATABASE_ADMIN_URL: setting('DATABASE_ADMIN_URL') };
  await run('npm', ['run', 'domain', '-w', '@ascend/api'], repo, base);
  await run(bin('ts-node'), ['-T', 'src/database/cli.ts', 'migrate'], api, {
    ...base,
    DATABASE_OWNER_URL: ownerUrl,
    DATABASE_URL: appUrl,
  });

  let dist = process.env.E2E_WEB_DIST ? path.resolve(repo, process.env.E2E_WEB_DIST) : null;
  if (!dist) {
    // Its own folder: `dist/` may be rebuilt by someone else while the suite is reading it.
    dist = path.join(web, 'e2e/.cache/dist');
    const build = ['build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'warn'];
    // Vite allows one build per project at a time; someone else's build is a reason to wait, not to fail.
    for (let attempt = 1; ; attempt += 1) {
      try {
        await run(bin('vite'), build, web, base);
        break;
      } catch (error) {
        if (attempt >= 30 || !/another Vite build process/i.test(String(error))) throw error;
        await new Promise((resolve) => setTimeout(resolve, 4000));
      }
    }
  }
  if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error(`No production build in ${dist}`);

  let log = '';
  const server = spawn(bin('ts-node'), ['-T', 'src/main.ts'], {
    cwd: api,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...base,
      NODE_ENV: 'test',
      API_PORT: String(apiPort),
      WEB_ORIGIN: origin,
      DATABASE_URL: appUrl,
      MAIL_DRIVER: 'smtp',
      SMTP_HOST: setting('SMTP_HOST') ?? 'localhost',
      SMTP_PORT: setting('SMTP_PORT') ?? '1045',
      STORAGE_DRIVER: 'local',
      STORAGE_LOCAL_DIR: uploads,
      ORIGIN_VERIFY_SECRET: originVerifySecret,
      TRUST_PROXY_HOPS: '1',
      // Every test arrives from the same address; the limits themselves are proven by the API e2e suite.
      THROTTLE_GLOBAL_PER_MINUTE: '100000',
      THROTTLE_DEMO_PER_HOUR: '100000',
      THROTTLE_MAGIC_LINK_PER_HOUR: '100000',
    },
  });
  server.stdout.on('data', (chunk: Buffer) => (log += chunk.toString()));
  server.stderr.on('data', (chunk: Buffer) => (log += chunk.toString()));

  const stopApi = async () => {
    if (server.exitCode !== null || !server.pid) return;
    const exited = new Promise((resolve) => server.once('exit', resolve));
    try {
      // The whole group: ts-node may have children of its own.
      process.kill(-server.pid, 'SIGTERM');
    } catch {
      return;
    }
    const timer = setTimeout(() => {
      try {
        process.kill(-server.pid!, 'SIGKILL');
      } catch {
        /* already gone */
      }
    }, 8000);
    await exited;
    clearTimeout(timer);
  };

  let edge: Awaited<ReturnType<typeof startEdge>> | undefined;
  try {
    await waitForHealth(`http://127.0.0.1:${apiPort}/api/v1/health`, {}, server, () => log);
    edge = await startEdge({ dist, port: edgePort, apiPort, originVerifySecret });
  } catch (error) {
    await stopApi();
    throw error;
  }

  // Workers are started after this function and inherit the environment.
  process.env.E2E_BASE_URL = edge.origin;
  process.env.E2E_API_DIRECT_URL = `http://127.0.0.1:${apiPort}`;
  process.env.E2E_API_LOG = path.join(web, 'test-results/api.log');

  return async () => {
    await edge?.close();
    await stopApi();
    fs.rmSync(uploads, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(process.env.E2E_API_LOG!), { recursive: true });
    fs.writeFileSync(process.env.E2E_API_LOG!, log);
  };
}
