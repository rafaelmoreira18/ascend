import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Locator, type Page, type Response } from '@playwright/test';
import { KNOWN_ISSUES, type KnownIssue } from '../a11y.known-issues';

export { expect };

type AxeNode = Awaited<ReturnType<AxeBuilder['analyze']>>['violations'][number]['nodes'][number];

function knownIssueFor(rule: string, node: AxeNode): KnownIssue | undefined {
  return KNOWN_ISSUES.find((issue) => {
    if (issue.rule !== rule) return false;
    if (issue.foreground) {
      const measured = [...node.any, ...node.all, ...node.none]
        .map((check) => (check.data as { fgColor?: string } | null)?.fgColor?.toLowerCase())
        .filter(Boolean);
      return measured.length > 0 && measured.every((colour) => issue.foreground!.includes(colour!));
    }
    return issue.html ? issue.html.test(node.html) : false;
  });
}

/**
 * What every spec gets on top of Playwright's `page`:
 *
 * - `app`: the gestures of a visitor (start the demo, open the profile, read the hero), written once.
 * - a watch on the page: an uncaught exception, or anything the content security policy of the edge
 *   blocks, fails the test even when every assertion passed.
 */
export interface App {
  /** Landing -> Try the demo -> Today with the seeded day on screen. */
  startDemo(): Promise<void>;
  /** The day ring of Today. */
  ring: Locator;
  /** `{ done, total }` as the ring announces them. */
  ringCount(): Promise<{ done: number; total: number }>;
  /** Total XP shown in the hero, once the count-up has settled. */
  xp(): Promise<number>;
  /** Consecutive perfect days shown in the hero. */
  dayStreak(): Promise<number>;
  /** Waits for the write of a habit log to be answered by the API. */
  nextLog(): Promise<Response>;
  openProfile(): Promise<Locator>;
  goToTab(name: 'Today' | 'Goals' | 'Habits' | 'Insights' | 'Learn'): Promise<void>;
  /**
   * Leaves the page controlled by the service worker with the day's reads in its cache, as on any visit
   * after the first: the worker installs during the first load and takes over on the next navigation.
   */
  returnAsInstalled(): Promise<void>;
  /** The level-up celebration covers the screen; a test that may trigger it moves it out of the way. */
  dismissCelebration(): Promise<void>;
  /** No serious or critical accessibility violation on what is on screen now. */
  expectAccessible(context: string): Promise<void>;
}

const number = (text: string | null) => Number((text ?? '').replace(/[^\d]/g, ''));

/** Waits until a number on screen stops changing (count-up animations), then returns it. */
async function settled(read: () => Promise<number>): Promise<number> {
  let previous = await read();
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const current = await read();
    if (current === previous) return current;
    previous = current;
  }
  return previous;
}

function createApp(page: Page): App {
  const hero = page.getByRole('region', { name: 'Your day' });
  const ring = page.getByRole('img', { name: /habits done today|Nothing scheduled/ });

  const app: App = {
    ring,

    async startDemo() {
      await page.goto('/');
      await page.getByRole('button', { name: 'Try the demo' }).click();
      await page.waitForURL('**/today');
      await expect(ring).toBeVisible();
    },

    async ringCount() {
      const label = (await ring.getAttribute('aria-label')) ?? '';
      const match = /(\d+) of (\d+)/.exec(label);
      return match ? { done: Number(match[1]), total: Number(match[2]) } : { done: 0, total: 0 };
    },

    xp: () =>
      settled(async () =>
        number(
          await hero
            .locator('span')
            .filter({ hasText: /^\s*[\d.,\s]+XP\s*$/ })
            .first()
            .innerText(),
        ),
      ),

    dayStreak: async () =>
      number(await page.getByRole('img', { name: /perfect days? in a row/ }).getAttribute('aria-label')),

    nextLog: () =>
      page.waitForResponse(
        (response) => /\/habits\/[^/]+\/logs\//.test(response.url()) && response.request().method() === 'PUT',
      ),

    async openProfile() {
      await page.getByRole('button', { name: 'Profile and settings' }).click();
      const sheet = page.getByRole('dialog', { name: /Profile|Perfil/ });
      await expect(sheet).toBeVisible();
      return sheet;
    },

    async goToTab(name) {
      await page
        .getByRole('navigation', { name: 'Sections' })
        .getByRole('link', { name, exact: true })
        .click();
      await page.waitForURL(`**/${name.toLowerCase()}`);
    },

    async returnAsInstalled() {
      await page.evaluate(() => navigator.serviceWorker.ready);
      await page.reload();
      await expect(ring).toBeVisible();
      await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
      // The reads of this load went through the worker; give it a moment to store them.
      await expect
        .poll(() =>
          page.evaluate(async () =>
            (await caches.has('ascend-api')) ? (await (await caches.open('ascend-api')).keys()).length : 0,
          ),
        )
        .toBeGreaterThanOrEqual(2);
    },

    async dismissCelebration() {
      const celebration = page.getByText('Tap to continue');
      if (await celebration.isVisible().catch(() => false)) {
        await celebration.click();
        await expect(celebration).toBeHidden();
      }
    },

    async expectAccessible(context) {
      // Entrance animations fade content in; contrast measured half way through would be a false alarm.
      await page.waitForTimeout(600);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
        .analyze();
      const known: string[] = [];
      const blocking: string[] = [];
      for (const violation of results.violations) {
        if (violation.impact !== 'serious' && violation.impact !== 'critical') continue;
        // Experimental rules have too many false positives to gate on.
        if (violation.tags.includes('experimental')) continue;
        const failing = violation.nodes.filter((node) => {
          const issue = knownIssueFor(violation.id, node);
          if (issue) known.push(`${violation.id}: ${issue.reason} (${issue.owner})`);
          return !issue;
        });
        if (failing.length === 0) continue;
        blocking.push(
          `${violation.id} (${violation.impact}): ${violation.help}\n` +
            failing
              .slice(0, 6)
              .map(
                (node) =>
                  `    ${node.target.join(' ')}\n      ${node.html.slice(0, 200)}\n      ${node.failureSummary?.split('\n').join(' ')}`,
              )
              .join('\n'),
        );
      }
      for (const description of new Set(known)) {
        const annotation = { type: 'known accessibility issue', description: `${context}: ${description}` };
        if (!test.info().annotations.some((existing) => existing.description === annotation.description)) {
          test.info().annotations.push(annotation);
        }
      }
      expect(blocking.join('\n'), `${context}: serious or critical accessibility violations`).toBe('');
    },
  };
  return app;
}

export const test = base.extend<{ app: App; pageWatch: void; expectedPageProblems: RegExp[] }>({
  /** Problems a test provokes on purpose (`test.use({ expectedPageProblems: [...] })`); anything else fails it. */
  expectedPageProblems: [[], { option: true }],

  app: async ({ page }, use) => {
    await use(createApp(page));
  },

  pageWatch: [
    async ({ page, expectedPageProblems }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(`uncaught: ${error.message}`));
      page.on('console', (message) => {
        if (message.type() === 'error' && /Content Security Policy/i.test(message.text())) {
          problems.push(`blocked by the content security policy: ${message.text()}`);
        }
      });
      await use();
      const unexpected = problems.filter(
        (problem) => !expectedPageProblems.some((allowed) => allowed.test(problem)),
      );
      expect(unexpected, unexpected.join('\n')).toHaveLength(0);
    },
    { auto: true },
  ],
});

/** A fresh address per call: the mail server is shared by every run. */
export function uniqueEmail(prefix = 'e2e'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}
