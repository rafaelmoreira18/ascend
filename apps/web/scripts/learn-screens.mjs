#!/usr/bin/env node
/**
 * Walks the Learn tab on a phone against a running app and real API, and saves what it sees.
 *
 *   node apps/web/scripts/learn-screens.mjs --base=http://localhost:4400 [--out=docs/screenshots]
 *
 * It needs the network: the API reads the podcast directory and a real feed, and the browser streams a
 * real episode for a few seconds. It checks what it does (search, follow, play, resume) and exits with 1
 * when something did not behave.
 */
/* global window, document -- the callbacks handed to the page run in the browser */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) =>
  (process.argv.find((item) => item.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).split('=')[1];
const base = arg('base', 'http://localhost:4400');
const out = path.resolve(root, arg('out', 'docs/screenshots'));
fs.mkdirSync(out, { recursive: true });

const problems = [];
const check = (condition, message) => {
  console.log(`${condition ? 'ok  ' : 'FAIL'} ${message}`);
  if (!condition) problems.push(message);
};

const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'en-US',
    colorScheme: 'dark',
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    // Covers and audio come from third parties; a 404 of theirs is not a defect of the app.
    if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) {
      problems.push(`console: ${message.text()}`);
    }
  });
  const shot = async (name, options = {}) => {
    await page.screenshot({ path: path.join(out, `${name}.png`), ...options });
    console.log(`     ${path.relative(root, path.join(out, `${name}.png`))}`);
  };
  const settle = (ms = 1200) => page.waitForTimeout(ms);
  const player = () =>
    page.evaluate(() => {
      const audio = window.__ascendAudio;
      return audio ? { time: audio.currentTime, paused: audio.paused, rate: audio.playbackRate } : null;
    });
  // The player creates its element with `new Audio()`: keep a handle on it to read what really plays.
  await page.addInitScript(() => {
    const Native = window.Audio;
    window.Audio = function Audio(...args) {
      const element = new Native(...args);
      window.__ascendAudio = element;
      return element;
    };
  });

  await page.goto(base, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Try the demo' }).click();
  await page.waitForURL('**/today');
  await page.getByRole('link', { name: 'Learn', exact: true }).click();
  await page.waitForURL('**/learn');
  await page.getByRole('heading', { name: 'Continue listening' }).waitFor();
  await settle(1800);
  check(
    (await page
      .getByRole('link', { name: /Hidden Brain|Huberman Lab|The Daily Stoic|HBR IdeaCast/ })
      .count()) === 4,
    'the demo follows four shows',
  );
  check(await page.getByText(/of 15 min/).isVisible(), 'today’s listening goal is shown');
  await shot('learn');

  await page.getByRole('button', { name: 'Self-improvement', exact: true }).click();
  await page.getByRole('heading', { name: /Most listened in Self-improvement/ }).waitFor();
  await page.locator('main li a[href^="/learn/shows/"]').first().waitFor({ timeout: 20_000 });
  await settle();
  check(
    (await page.locator('main li a[href^="/learn/shows/"]').count()) >= 5,
    'a topic lists its most listened shows',
  );
  await shot('learn-topic');
  await page.getByRole('button', { name: 'Self-improvement', exact: true }).click();

  await page.getByRole('searchbox', { name: 'Search podcasts' }).fill('stoic');
  await page.getByRole('heading', { name: 'Results for “stoic”' }).waitFor();
  await page
    .getByRole('link', { name: /The Daily Stoic/ })
    .first()
    .waitFor({ timeout: 20_000 });
  await settle();
  check(page.url().includes('q=stoic'), 'the search is kept in the address');
  await shot('learn-search');

  await page
    .getByRole('link', { name: /The Daily Stoic/ })
    .first()
    .click();
  await page.waitForURL('**/learn/shows/*');
  await page.getByRole('heading', { name: 'Episodes' }).waitFor({ timeout: 30_000 });
  await page.locator('main ul li h3').first().waitFor({ timeout: 30_000 });
  await settle(1500);
  const firstPage = await page.locator('main ul li h3').count();
  check(firstPage === 20, `the first page of a show has 20 episodes (${firstPage})`);
  await shot('learn-show');

  await page.getByRole('button', { name: 'Load more episodes' }).scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelectorAll('main ul li h3').length >= 40, null, {
    timeout: 20_000,
  });
  check(true, 'the next page loads as the list is scrolled');
  await page.evaluate(() => window.scrollTo(0, 0));

  // Queue two episodes, then play the newest one.
  const queued = page.getByRole('button', { name: /(^Remove|: remove) .* from the queue$/ });
  const queuedBefore = await queued.count();
  const queueButtons = page.getByRole('button', { name: /^Up next: add .* to the queue$/ });
  await queueButtons.nth(1).click();
  await settle(500);
  await queueButtons.nth(1).click();
  await settle(600);
  check((await queued.count()) === queuedBefore + 2, 'two episodes were queued');

  await page
    .getByRole('button', { name: /^Play / })
    .first()
    .click();
  await page.getByRole('button', { name: 'Open the player' }).waitFor();
  await page.waitForFunction(
    () => window.__ascendAudio && !window.__ascendAudio.paused && window.__ascendAudio.currentTime > 2,
    null,
    { timeout: 45_000 },
  );
  check(true, 'a real episode plays');
  await settle(600);
  await shot('learn-show-playing');

  await page.getByRole('button', { name: 'Open the player' }).click();
  await page.getByRole('dialog', { name: 'Now playing' }).waitFor();
  await settle(900);
  await shot('learn-player');

  const before = (await player()).time;
  await page.getByRole('button', { name: 'Forward 30 seconds' }).click();
  await settle(1500);
  check((await player()).time >= before + 28, 'forward 30 moves the playhead');
  await page.getByRole('button', { name: 'Back 15 seconds' }).click();
  await settle(1200);
  const afterBack = (await player()).time;
  check(afterBack >= before + 12 && afterBack < before + 30, 'back 15 moves it back');
  await page.getByRole('button', { name: /^Playback speed/ }).click();
  check((await player()).rate === 1.25, 'the speed button changes the rate of the audio');
  await page.getByRole('button', { name: 'Sleep timer' }).click();
  await page.getByRole('radio', { name: '30 min' }).click();
  await settle(1200);
  check(await page.getByText(/Pauses in (30:00|29:\d\d)/).isVisible(), 'the sleep timer counts down');
  await page.getByRole('dialog').locator('h3', { hasText: 'Up next' }).scrollIntoViewIfNeeded();
  await settle(500);
  await shot('learn-player-queue');

  // Seek far ahead with the keyboard on the scrubber, pause, and reload: it must come back there.
  const slider = page.getByRole('slider', { name: 'Position in the episode' });
  await slider.focus();
  for (let i = 0; i < 2; i += 1) await page.keyboard.press('PageUp');
  await settle(1500);
  await page.getByRole('dialog').getByRole('button', { name: 'Pause', exact: true }).click();
  await settle(1500);
  const stopped = (await player()).time;
  check((await player()).paused, 'pause pauses');
  await page.keyboard.press('Escape');
  await settle(600);

  await page.goto(`${base}/learn`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Open the player' }).waitFor();
  await page.getByRole('heading', { name: 'Continue listening' }).waitFor();
  await settle(1500);
  check(
    await page
      .locator('main')
      .getByText(/The Daily Stoic/)
      .first()
      .isVisible(),
    'the episode is offered in “Continue listening”',
  );
  await shot('learn-continue');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.waitForFunction(
    () => window.__ascendAudio && !window.__ascendAudio.paused && window.__ascendAudio.currentTime > 1,
    null,
    { timeout: 45_000 },
  );
  const resumed = (await player()).time;
  check(
    Math.abs(resumed - stopped) < 8,
    `after a reload it resumes where it stopped (${Math.round(stopped)}s -> ${Math.round(resumed)}s)`,
  );
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await settle(800);

  // Light theme, for the record.
  await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
  await settle(500);
  await shot('learn-light');
} finally {
  await browser.close();
}

if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('\nLearn walk-through passed.');
