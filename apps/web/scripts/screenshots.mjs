#!/usr/bin/env node
/**
 * Takes the screenshots of the app into docs/screenshots (the list is in the README).
 *
 *   npm run build:mock -w @ascend/web
 *   node apps/web/scripts/screenshots.mjs --serve        (starts and stops `vite preview` on the mock build)
 *   node apps/web/scripts/screenshots.mjs --base=http://localhost:4400   (against a server that is running)
 *   node apps/web/scripts/screenshots.mjs --serve --only=today,insights-light
 *
 * It drives the real flow against the in-memory API: landing, Try the demo, every tab, the sheets, a
 * goal page, the vision board and the morning session on a phone in the dark theme; then Today and
 * Insights in the light theme and at desktop width. It exits with 1 when the page reported an error.
 */
/* global document -- the callbacks handed to the page run in the browser */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'docs/screenshots');
const args = process.argv.slice(2);
const base = (args.find((arg) => arg.startsWith('--base=')) ?? '--base=http://localhost:4400').split('=')[1];
const only = (args.find((arg) => arg.startsWith('--only=')) ?? '--only=')
  .split('=')[1]
  .split(',')
  .filter(Boolean);
const want = (...names) => only.length === 0 || names.some((name) => only.includes(name));
const phone = { width: 390, height: 844 };
const desktop = { width: 1280, height: 800 };
const problems = [];

async function waitForServer(url, attempts = 60) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No server at ${url}`);
}

let server = null;
if (args.includes('--serve')) {
  server = spawn('npx', ['vite', 'preview', '--mode', 'mock', '--outDir', 'dist-mock'], {
    cwd: root,
    stdio: 'ignore',
  });
}

/** A signed-in demo on Today, in its own browser context (its own storage, so its own mock account). */
async function openDemo(browser, { viewport, mobile, theme }) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    isMobile: mobile,
    hasTouch: mobile,
    locale: 'en-US',
    colorScheme: theme,
    // Entrance animations are part of the product; the stills should show the settled state.
    reducedMotion: 'no-preference',
  });
  // The device's theme is a stored preference, read before the first paint.
  await context.addInitScript((value) => {
    if (!localStorage.getItem('ascend.prefs')) {
      localStorage.setItem(
        'ascend.prefs',
        JSON.stringify({ state: { theme: value, locale: 'en', soundEnabled: false }, version: 1 }),
      );
    }
  }, theme);
  const page = await context.newPage();
  page.on('pageerror', (error) => problems.push(`[page error] ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`[console] ${message.text()}`);
  });
  const settle = (ms = 1400) => page.waitForTimeout(ms);
  const shot = async (name, options = {}) => {
    await page.screenshot({ path: path.join(out, `${name}.png`), ...options });
    console.log(`docs/screenshots/${name}.png`);
  };
  /**
   * The whole page in one still. The viewport grows to the height of the page for the shot, so what is
   * fixed to the screen (the tab bar) is drawn once, at the end, instead of across the middle.
   */
  const fullShot = async (name) => {
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: viewport.width, height });
    await settle(500);
    await shot(name);
    await page.setViewportSize(viewport);
    await settle(300);
  };
  const tab = async (name) => {
    await page
      .getByRole('navigation', { name: 'Sections' })
      .getByRole('link', { name, exact: true })
      .click();
    await page.waitForURL(`**/${name.toLowerCase()}`);
    await page.waitForLoadState('networkidle');
    await settle(1800);
  };

  await page.goto(base, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Try the demo' }).waitFor();
  await settle(1800);
  const landing = () => shot('landing');
  const enter = async () => {
    await page.getByRole('button', { name: 'Try the demo' }).click();
    await page.waitForURL('**/today');
    await page.getByRole('img', { name: /habits done today/ }).waitFor();
    await settle(2200);
  };
  return { context, page, shot, fullShot, settle, tab, landing, enter };
}

fs.mkdirSync(out, { recursive: true });
let browser;
try {
  await waitForServer(base);
  browser = await chromium.launch();

  // --- phone, dark: every tab and the flows around them --------------------------------------------
  {
    const { context, page, shot, fullShot, settle, tab, landing, enter } = await openDemo(browser, {
      viewport: phone,
      mobile: true,
      theme: 'dark',
    });
    if (want('landing')) await landing();
    await enter();
    if (want('today')) await shot('today');
    if (want('today', 'today-full')) await fullShot('today-full');

    if (want('quick-log')) {
      await page.getByRole('button', { name: 'Quick log' }).click();
      await page.getByRole('dialog', { name: 'Quick log' }).waitFor();
      await settle(900);
      await shot('quick-log');
      await page.keyboard.press('Escape');
      await settle(500);
    }

    if (want('profile')) {
      await page.getByRole('button', { name: 'Profile and settings' }).click();
      await page.getByRole('dialog').waitFor();
      await settle(900);
      await shot('profile');
      await page.keyboard.press('Escape');
      await settle(500);
    }

    if (want('goals', 'goals-full', 'goal-detail')) {
      await tab('Goals');
      await shot('goals');
      await fullShot('goals-full');
      await page.locator('a[href^="/goals/"]').first().click();
      await page.waitForURL(/\/goals\/[^/]+$/);
      await page.waitForLoadState('networkidle');
      await settle(1500);
      await fullShot('goal-detail');
    }

    if (want('habits', 'create-habit')) {
      await tab('Habits');
      await page.getByRole('button', { name: 'New habit' }).waitFor();
      await shot('habits');
      await page.getByRole('button', { name: 'New habit' }).click();
      await page.getByRole('dialog').waitFor();
      await settle(900);
      await shot('create-habit-kind');
      await page.getByRole('button', { name: /^Count/ }).click();
      await settle(700);
      // The name field takes focus; on a phone that raises the keyboard, in a still it only shows the caret.
      await page.getByLabel('Name').fill('Stretch breaks');
      await page.getByLabel('Unit').fill('breaks');
      await page.getByLabel('Name').blur();
      await settle(400);
      await shot('create-habit');
      await page.keyboard.press('Escape');
      await settle(500);
    }

    if (want('insights', 'insights-full')) {
      await tab('Insights');
      await shot('insights');
      await fullShot('insights-full');
    }

    if (want('learn')) {
      await tab('Learn');
      await shot('learn');
    }

    if (want('vision-board')) {
      await page.goto(`${base}/vision`, { waitUntil: 'networkidle' });
      await settle(1800);
      await shot('vision-board');
    }

    if (want('morning', 'morning-intro', 'morning-gratitude', 'morning-vision')) {
      await page.goto(`${base}/morning`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Begin' }).waitFor();
      await settle(1500);
      await shot('morning-intro');
      await page.getByRole('button', { name: 'Begin' }).click();
      await page.getByRole('button', { name: 'Skip the breathing' }).click();
      await page.getByLabel('Gratitude 1').fill('A quiet house before everyone wakes up');
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByLabel('Gratitude 2').fill('Legs that carried me through the long run');
      await settle(600);
      await shot('morning-gratitude');
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByLabel('Gratitude 3').fill('Work that asks something of me');
      await page.getByRole('button', { name: 'Continue' }).click();
      await page.getByLabel('Outcome 1').waitFor();
      await page.getByLabel('Outcome 1').blur();
      // The first picture fades in slowly behind the outcomes.
      await settle(3500);
      await shot('morning-vision');
      await page.getByRole('button', { name: 'Leave the session' }).click();
      await page.waitForURL('**/today');
    }

    // Last on this account: it changes the day.
    if (want('today-checked')) {
      await page.goto(`${base}/today`, { waitUntil: 'networkidle' });
      await page.getByRole('img', { name: /habits done today/ }).waitFor();
      await settle(1500);
      await page.getByRole('checkbox', { checked: false }).first().click();
      await settle(1200);
      await shot('today-checked');
    }

    // The wheel with nothing above it: the demo banner is dismissed, which lasts for the session.
    if (want('goals-wheel')) {
      await page.goto(`${base}/goals`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Dismiss' }).click();
      await settle(1800);
      await shot('goals-wheel');
    }

    if (want('styleguide')) {
      await page.goto(`${base}/ui`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Ascend UI' }).waitFor();
      await settle(2200);
      await fullShot('styleguide');
    }
    await context.close();
  }

  // --- phone, light --------------------------------------------------------------------------------
  if (want('today-light', 'insights-light')) {
    const { context, shot, tab, enter } = await openDemo(browser, {
      viewport: phone,
      mobile: true,
      theme: 'light',
    });
    await enter();
    if (want('today-light')) await shot('today-light');
    if (want('insights-light')) {
      await tab('Insights');
      await shot('insights-light');
    }
    await context.close();
  }

  // --- desktop, dark: the rail and the wide Insights -----------------------------------------------
  if (want('today-desktop', 'insights-desktop')) {
    const { context, shot, tab, enter } = await openDemo(browser, {
      viewport: desktop,
      mobile: false,
      theme: 'dark',
    });
    await enter();
    if (want('today-desktop')) await shot('today-desktop');
    if (want('insights-desktop')) {
      await tab('Insights');
      await shot('insights-desktop');
    }
    await context.close();
  }
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
}

if (problems.length > 0) {
  console.error([...new Set(problems)].join('\n'));
  process.exit(1);
}
