import { defineConfig, devices } from '@playwright/test';

/**
 * Browser suite: the production build of the web against the real API (`e2e/support/stack.ts` boots
 * both on free ports and stops them).
 *
 *   npm run e2e:web        phone (390x844) and desktop
 *   npm run lighthouse     Lighthouse budgets (e2e/lighthouse.budgets.json)
 *
 * Every spec runs on the phone project; the ones tagged `@desktop` also run at 1280x800, where the tab
 * bar becomes a rail. Each test creates its own account, so tests are independent and run in parallel.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.spec\.ts$/,
  globalSetup: './e2e/support/stack.ts',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 3,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    // Set by the global setup; workers start after it and read it from the environment.
    baseURL: process.env.E2E_BASE_URL,
    locale: 'en-US',
    timezoneId: 'America/Sao_Paulo',
    serviceWorkers: 'allow',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 15_000,
  },
  projects: [
    {
      name: 'phone',
      testIgnore: /lighthouse\.spec\.ts$/,
      use: {
        ...devices['Pixel 7'],
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
      },
    },
    {
      name: 'desktop',
      testIgnore: /lighthouse\.spec\.ts$/,
      grep: /@desktop/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      // Lighthouse drives its own Chrome over the debugging port: one run at a time.
      name: 'lighthouse',
      testMatch: /lighthouse\.spec\.ts$/,
      fullyParallel: false,
      retries: 0,
    },
  ],
});
