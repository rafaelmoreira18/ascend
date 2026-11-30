import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect, test } from '@playwright/test';
import lighthouse from 'lighthouse';

interface Budgets {
  pages: Array<{ name: string; path: string; signedIn: boolean }>;
  categories: Record<string, number>;
  metrics: Record<string, number>;
  transfer: Record<string, number>;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const budgets = JSON.parse(fs.readFileSync(path.join(here, 'lighthouse.budgets.json'), 'utf8')) as Budgets;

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

/**
 * Lighthouse against the production build, with the budgets of `lighthouse.budgets.json`. Lighthouse
 * drives the same Chromium Playwright ships, over the debugging port; for the signed-in page the demo
 * account is created first in that browser, and Lighthouse is told to keep its storage.
 *
 * Lighthouse no longer has a PWA category: installability is asserted in `pwa.spec.ts` (manifest, icons,
 * service worker, offline start).
 */
test.describe('Lighthouse', () => {
  test.setTimeout(180_000);

  for (const target of budgets.pages) {
    test(`${target.name} meets the budgets`, async ({ baseURL }, testInfo) => {
      const port = await freePort();
      const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ascend-lighthouse-'));
      const context = await chromium.launchPersistentContext(profile, {
        args: [`--remote-debugging-port=${port}`],
      });
      try {
        if (target.signedIn) {
          const page = context.pages()[0] ?? (await context.newPage());
          await page.goto(baseURL!);
          await page.getByRole('button', { name: 'Try the demo' }).click();
          await page.waitForURL('**/today');
          await page.goto('about:blank');
        }

        const result = await lighthouse(
          `${baseURL}${target.path}`,
          {
            port,
            output: ['json', 'html'],
            logLevel: 'error',
            onlyCategories: Object.keys(budgets.categories),
            // The session of the demo account must survive into the run.
            disableStorageReset: target.signedIn,
          },
          undefined,
        );
        if (!result) throw new Error('Lighthouse returned nothing');
        const { lhr, report } = result;
        const [json, html] = report as string[];
        // Kept as files next to the other test results, so a failed budget can be read in full.
        for (const [extension, body] of [
          ['json', json],
          ['html', html],
        ] as const) {
          const file = path.join(testInfo.project.outputDir, 'lighthouse', `${target.name}.${extension}`);
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, body!);
          await testInfo.attach(`lighthouse-${target.name}.${extension}`, { path: file });
        }
        expect(lhr.runtimeError, lhr.runtimeError?.message).toBeUndefined();

        const lines: string[] = [];
        const failures: string[] = [];
        const note = (label: string, value: string, limit: string, ok: boolean) => {
          lines.push(`  ${ok ? 'ok  ' : 'OVER'} ${label.padEnd(28)} ${value.padStart(10)}   budget ${limit}`);
          if (!ok) failures.push(`${label}: ${value} (budget ${limit})`);
        };

        for (const [id, minimum] of Object.entries(budgets.categories)) {
          const score = lhr.categories[id]?.score ?? 0;
          note(id, score.toFixed(2), `>= ${minimum}`, score >= minimum);
        }
        for (const [id, maximum] of Object.entries(budgets.metrics)) {
          const value = lhr.audits[id]?.numericValue ?? Number.POSITIVE_INFINITY;
          const shown = id === 'cumulative-layout-shift' ? value.toFixed(3) : `${Math.round(value)} ms`;
          note(id, shown, `<= ${maximum}`, value <= maximum);
        }
        const summary = (
          lhr.audits['resource-summary']?.details as
            { items?: Array<{ resourceType: string; transferSize: number }> } | undefined
        )?.items;
        const requests = (
          lhr.audits['network-requests']?.details as
            { items?: Array<{ resourceType?: string; transferSize?: number }> } | undefined
        )?.items;
        for (const [type, maximum] of Object.entries(budgets.transfer)) {
          const bytes =
            summary?.find((item) => item.resourceType === type)?.transferSize ??
            (requests ?? [])
              .filter((item) => type === 'total' || item.resourceType?.toLowerCase() === type)
              .reduce((sum, item) => sum + (item.transferSize ?? 0), 0);
          note(
            `transfer: ${type}`,
            `${(bytes / 1024).toFixed(0)} KB`,
            `<= ${(maximum / 1024).toFixed(0)} KB`,
            bytes <= maximum,
          );
        }

        // Which audits cost points, so a failed budget says where to look.
        const lost = Object.values(lhr.categories)
          .flatMap((category) =>
            category.auditRefs.filter((ref) => ref.weight > 0).map((ref) => lhr.audits[ref.id]),
          )
          .filter((audit) => audit && audit.score !== null && audit.score < 0.9)
          .map((audit) => `  - ${audit!.id}: ${audit!.displayValue ?? audit!.title}`);

        console.log(
          `Lighthouse, ${target.name} (${target.path})\n${lines.join('\n')}${lost.length ? `\n audits below 0.9\n${lost.join('\n')}` : ''}`,
        );
        expect(failures, `${target.name} is over budget:\n${failures.join('\n')}`).toHaveLength(0);
      } finally {
        await context.close();
        fs.rmSync(profile, { recursive: true, force: true });
      }
    });
  }
});
