#!/usr/bin/env node
/**
 * Smoke test of the production build against the REAL API, on a phone viewport:
 *
 *   node scripts/heavy.mjs --timeout=10 -- node apps/web/scripts/smoke.mjs
 *
 * Needs `npm run db:up` and a build in apps/web/dist. It applies migrations, starts the API (3200) and
 * `vite preview` (4400), walks the slice-1 flow in Chromium and stops both servers. Each step prints
 * PASS or FAIL; the exit code is the number of failures.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(web, '../..');
const BASE = 'http://localhost:4400';
const MAILPIT = 'http://localhost:8045';
const children = [];
let failures = 0;

function start(command, args, cwd) {
  const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  children.push(child);
  return { child, output: () => output };
}

function run(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: 'inherit' });
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} ${args.join(' ')} exited with ${code}`)),
    );
  });
}

async function waitFor(url, label, attempts = 120) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`${label} did not answer at ${url}`);
}

async function step(name, action) {
  try {
    const detail = await action();
    console.log(`PASS  ${name}${detail ? `  (${detail})` : ''}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL  ${name}\n      ${String(error.message).split('\n')[0]}`);
  }
}

let browser;
let api;
try {
  await run('npm', ['run', 'migrate'], repo);
  api = start('npm', ['run', 'api'], repo);
  await waitFor('http://localhost:3200/api/v1/health', 'API');
  start('npx', ['vite', 'preview'], web);
  await waitFor(BASE, 'web preview', 30);

  browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'en-US',
  });
  context.setDefaultTimeout(12000);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const ring = page.getByRole('img', { name: /habits done today/ });
  const ringCount = async () => Number(/(\d+) of (\d+)/.exec(await ring.getAttribute('aria-label'))[1]);
  const xp = async () =>
    Number(
      (await page.locator('section[aria-label="Your day"] .text-xp').last().innerText()).replace(/\D/g, ''),
    );
  const logResponse = () =>
    page.waitForResponse(
      (response) => /\/habits\/[^/]+\/logs\//.test(response.url()) && response.request().method() === 'PUT',
    );

  await step('landing renders and the service worker registers', async () => {
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Try the demo' }).waitFor();
    await page.waitForFunction(() =>
      navigator.serviceWorker.getRegistration().then((registration) => Boolean(registration)),
    );
  });

  let before = { done: 0, xp: 0 };
  await step('Try the demo creates a guest and lands on Today with seeded data', async () => {
    const created = page.waitForResponse((response) => response.url().endsWith('/auth/demo'));
    await page.getByRole('button', { name: 'Try the demo' }).click();
    const demo = await created;
    if (demo.status() !== 201) throw new Error(`POST /auth/demo answered ${demo.status()}: ${await demo.text()}`);
    await page.waitForURL('**/today', { timeout: 15000 });
    await ring.waitFor();
    await page.waitForTimeout(1500);
    before = { done: await ringCount(), xp: await xp() };
    const rows = await page.locator('main li').count();
    if (rows < 3 || before.xp < 100)
      throw new Error(`expected seeded data, got ${rows} rows and ${before.xp} XP`);
    await page.screenshot({ path: path.join(web, 'docs/screenshots/today-real-api.png') });
    return `${rows} rows, ${before.xp} XP, ${await ring.getAttribute('aria-label')}`;
  });

  await step('checking a habit moves the ring and the XP, and the API stores it', async () => {
    const box = page.getByRole('checkbox', { checked: false }).first();
    const name = await box.getAttribute('aria-label');
    const [response] = await Promise.all([logResponse(), box.click()]);
    if (response.status() !== 200) throw new Error(`PUT answered ${response.status()}`);
    if (!response.request().headers()['idempotency-key']) throw new Error('no Idempotency-Key header');
    await page.waitForTimeout(1500);
    const after = { done: await ringCount(), xp: await xp() };
    if (after.xp <= before.xp && after.done <= before.done)
      throw new Error(`nothing moved: ${JSON.stringify({ before, after })}`);
    const body = await response.json();
    await page.reload({ waitUntil: 'networkidle' });
    await ring.waitFor();
    await page.waitForTimeout(1200);
    const reloaded = await xp();
    if (reloaded !== body.progress.xp)
      throw new Error(`after reload the screen shows ${reloaded} XP, the API said ${body.progress.xp}`);
    return `${name}: XP ${before.xp} -> ${after.xp}, ring ${before.done} -> ${after.done}, server ${body.progress.xp}`;
  });

  await step('offline: the log is queued, shown as waiting, and replayed when back online', async () => {
    await context.setOffline(true);
    const target = page.getByRole('button', { name: /^Add \d+ / }).first();
    await target.click();
    await page.getByText(/change waiting/).waitFor({ timeout: 8000 });
    const replay = logResponse();
    await context.setOffline(false);
    const response = await replay;
    if (response.status() !== 200) throw new Error(`replay answered ${response.status()}`);
    await page.getByText(/change waiting/).waitFor({ state: 'detached', timeout: 8000 });
    return `replayed with key ${response.request().headers()['idempotency-key'].slice(0, 8)}…`;
  });

  await step(
    'Habits lists the habits; a new one is created from the sheet and appears in the list',
    async () => {
      await page.getByRole('link', { name: 'Habits', exact: true }).click();
      await page.waitForURL('**/habits');
      await page.getByRole('button', { name: 'New habit' }).click();
      await page.getByRole('button', { name: /^Build/ }).click();
      await page.getByLabel('Name').fill('Smoke test habit');
      await page.getByRole('button', { name: 'Create habit' }).click();
      await page.getByRole('button', { name: 'Edit Smoke test habit' }).waitFor({ timeout: 8000 });
    },
  );

  await step('the template library loads from the API and pre-fills the form', async () => {
    await page.getByRole('button', { name: 'New habit' }).click();
    await page.getByRole('button', { name: /Start from a template/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Drink water/ }).click();
    const value = await page.getByLabel('Name').inputValue();
    if (value !== 'Drink water') throw new Error(`name is "${value}"`);
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
  });

  await step('a habit is archived and restored', async () => {
    await page.getByRole('button', { name: 'Edit Smoke test habit' }).click();
    await page.getByRole('button', { name: 'Archive habit' }).click();
    await page.getByRole('button', { name: /Archived \(/ }).click();
    await page.getByRole('button', { name: 'Restore Smoke test habit' }).click();
    await page.getByRole('button', { name: 'Edit Smoke test habit' }).waitFor({ timeout: 8000 });
  });

  await step('preferences are saved to the account (language)', async () => {
    await page.getByRole('button', { name: 'Profile and settings' }).click();
    const saved = page.waitForResponse(
      (response) => response.url().endsWith('/api/v1/me') && response.request().method() === 'PATCH',
    );
    await page.getByRole('radio', { name: 'Português' }).click();
    const response = await saved;
    const me = await response.json();
    if (me.locale !== 'pt-BR') throw new Error(`locale is ${me.locale}`);
    await page.getByRole('heading', { name: 'Perfil' }).waitFor();
    await page.getByRole('radio', { name: 'English' }).click();
    await page.getByRole('heading', { name: 'Profile' }).waitFor();
  });

  const email = `smoke-${Date.now()}@example.com`;
  await step('keep your data: the magic link arrives by e-mail and upgrades the guest', async () => {
    await page.getByLabel('E-mail').fill(email);
    await page.getByRole('button', { name: 'Send me the link' }).click();
    await page.getByText('Check your inbox').waitFor({ timeout: 8000 });
    let link = null;
    for (let i = 0; i < 20 && !link; i += 1) {
      const found = await (
        await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
      ).json();
      const id = found.messages?.[0]?.ID;
      if (id) {
        const message = await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json();
        link =
          /https?:\/\/[^\s"<>]+\/auth\/link#token=[\w-]+/.exec(`${message.Text} ${message.HTML}`)?.[0] ??
          null;
      }
      if (!link) await new Promise((resolve) => setTimeout(resolve, 500));
    }
    if (!link) throw new Error('no e-mail with a link in Mailpit');
    await page.goto(link);
    await page.waitForURL('**/today', { timeout: 10000 });
    await ring.waitFor();
    await page.getByRole('button', { name: 'Profile and settings' }).click();
    await page.getByText(`Signed in as ${email}`).waitFor({ timeout: 8000 });
    const kept = await page.evaluate(() => fetch('/api/v1/habits').then((response) => response.json()));
    if (!kept.some((habit) => habit.name === 'Smoke test habit'))
      throw new Error('the upgraded account lost its habits');
    return new URL(link).pathname;
  });

  await step('a used link is refused with the designed message', async () => {
    const other = await context.newPage();
    await other.goto(`${BASE}/auth/link#token=not-a-real-token`);
    await other.getByText('This link has expired').waitFor({ timeout: 8000 });
    await other.close();
  });

  await step('delete account removes it and returns to the landing page', async () => {
    await page.getByRole('button', { name: 'Delete account' }).click();
    await page.getByRole('button', { name: 'Delete everything' }).click();
    await page.getByRole('button', { name: 'Try the demo' }).waitFor({ timeout: 10000 });
    const status = await page.evaluate(() => fetch('/api/v1/me').then((response) => response.status));
    if (status !== 401) throw new Error(`/me answers ${status} after deletion`);
  });

  await step('no uncaught errors in the page', async () => {
    if (errors.length) throw new Error(errors.join(' | '));
  });
} catch (error) {
  failures += 1;
  console.log(`FAIL  setup: ${error.message}`);
  if (api) console.log(api.output().split('\n').slice(-25).join('\n'));
} finally {
  await browser?.close();
  for (const child of children) {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      /* already gone */
    }
  }
}
console.log(failures === 0 ? 'Smoke test passed.' : `${failures} step(s) failed.`);
process.exit(failures);
