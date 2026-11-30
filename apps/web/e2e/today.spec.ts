import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

/** Taps a count or timed habit up to its target, one step at a time, as a thumb would. */
async function fillUp(page: Page, name: string): Promise<void> {
  // The button is named by the action and by the ring inside it, which says where the habit stands.
  const button = page.getByRole('button', { name: new RegExp(`^Add .+ to ${name} \\d+ of \\d+`) });
  const ring = button.getByRole('img');
  for (let taps = 0; taps < 40; taps += 1) {
    const label = (await ring.getAttribute('aria-label')) ?? '';
    const [, value, target] = /^(\d+) of (\d+)/.exec(label) ?? [];
    if (Number(value) >= Number(target)) return;
    await button.click();
    await expect(ring).not.toHaveAttribute('aria-label', label);
  }
  throw new Error(`${name} never reached its target`);
}

test.describe('Today', () => {
  test('the demo lands on a seeded day @desktop', async ({ page, app }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Run your life on purpose.' })).toBeVisible();
    await page.getByRole('button', { name: 'Try the demo' }).click();
    await page.waitForURL('**/today');

    // Ninety days of history: a level well past the first, a streak in progress, a day half done.
    await expect(app.ring).toBeVisible();
    const { done, total } = await app.ringCount();
    expect(total).toBeGreaterThanOrEqual(5);
    expect(done).toBeGreaterThan(0);
    expect(done).toBeLessThan(total);
    expect(await app.xp()).toBeGreaterThan(1000);
    expect(await app.dayStreak()).toBeGreaterThan(0);
    await expect(page.getByRole('region', { name: 'Habits' }).getByRole('listitem')).not.toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Tasks due' }).getByRole('listitem')).not.toHaveCount(0);
    await expect(page.getByText('Demo account. It is erased in 24 hours.')).toBeVisible();
  });

  test('checking a build, a count and a quit habit moves the ring and the XP, and the server agrees', async ({
    page,
    app,
  }) => {
    await app.startDemo();
    const before = { ring: await app.ringCount(), xp: await app.xp() };

    // Build: one check.
    const build = page.getByRole('checkbox', { name: 'Done: Track spending' });
    await expect(build).not.toBeChecked();
    const [buildLog] = await Promise.all([app.nextLog(), build.click()]);
    expect(buildLog.status()).toBe(200);
    expect(buildLog.request().headers()['idempotency-key']).toBeTruthy();
    await expect(build).toBeChecked();
    await expect(app.ring).toHaveAccessibleName(
      `${before.ring.done + 1} of ${before.ring.total} habits done today`,
    );
    const afterBuild = await app.xp();
    expect(afterBuild).toBeGreaterThan(before.xp);

    // Count: every tap is a step; the habit is done when the number reaches the target.
    await fillUp(page, 'Drink water');
    await expect(page.getByRole('img', { name: '8 of 8 glasses' })).toBeVisible();
    await expect(app.ring).toHaveAccessibleName(
      `${before.ring.done + 2} of ${before.ring.total} habits done today`,
    );
    const afterCount = await app.xp();
    expect(afterCount).toBeGreaterThan(afterBuild);

    // Quit: holding the line is the check.
    const held = page.getByRole('button', { name: 'I held: No added sugar' });
    await held.click();
    await expect(held).toHaveAttribute('aria-pressed', 'true');
    await expect(app.ring).toHaveAccessibleName(
      `${before.ring.done + 3} of ${before.ring.total} habits done today`,
    );
    const afterQuit = await app.xp();
    expect(afterQuit).toBeGreaterThan(afterCount);

    // What the screen shows optimistically is what the API stored.
    await expect(page.getByRole('status').filter({ hasText: /waiting|Saving/ })).toHaveCount(0);
    await page.reload();
    await expect(app.ring).toHaveAccessibleName(
      `${before.ring.done + 3} of ${before.ring.total} habits done today`,
    );
    expect(await app.xp()).toBe(afterQuit);
    await expect(page.getByRole('checkbox', { name: 'Done: Track spending' })).toBeChecked();

    // Undoing a check takes its XP back: the ledger loses the event.
    await page.getByRole('checkbox', { name: 'Done: Track spending' }).click();
    await expect(app.ring).toHaveAccessibleName(
      `${before.ring.done + 2} of ${before.ring.total} habits done today`,
    );
    expect(await app.xp()).toBe(afterQuit - (afterBuild - before.xp));
  });

  test('a slip is recorded, shown, and can be taken back', async ({ page, app }) => {
    await app.startDemo();
    const slipped = page.getByRole('button', { name: 'I slipped: No added sugar' });
    await slipped.click();
    await expect(slipped).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Slipped today')).toBeVisible();
    await slipped.click();
    await expect(slipped).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByText('Slipped today')).toBeHidden();
  });

  test('finishing everything scheduled makes a perfect day and extends the streak', async ({ page, app }) => {
    test.slow();
    await app.startDemo();
    const before = { ring: await app.ringCount(), xp: await app.xp(), streak: await app.dayStreak() };

    const habits = page.getByRole('region', { name: 'Habits' });
    for (const row of await habits.getByRole('listitem').all()) {
      await app.dismissCelebration();
      const check = row.getByRole('checkbox');
      const hold = row.getByRole('button', { name: /^I held: / });
      const add = row.getByRole('button', { name: /^Add / });
      if (await check.count()) {
        if (!(await check.isChecked())) await check.click();
      } else if (await hold.count()) {
        if ((await hold.getAttribute('aria-pressed')) !== 'true') await hold.click();
      } else if (await add.count()) {
        const name = await row.getByRole('paragraph').first().innerText();
        await fillUp(page, name);
      }
    }
    await app.dismissCelebration();

    await expect(app.ring).toHaveAccessibleName(
      `${before.ring.total} of ${before.ring.total} habits done today`,
    );
    await expect(page.getByRole('region', { name: 'Your day' }).getByText('Perfect day')).toBeVisible();
    expect(await app.dayStreak()).toBe(before.streak + 1);
    const after = await app.xp();
    // Every habit's own XP plus the perfect-day bonus.
    expect(after).toBeGreaterThanOrEqual(before.xp + 25 + 10 * (before.ring.total - before.ring.done));

    await expect(page.getByRole('status').filter({ hasText: /waiting|Saving/ })).toHaveCount(0);
    await page.reload();
    await expect(app.ring).toHaveAccessibleName(
      `${before.ring.total} of ${before.ring.total} habits done today`,
    );
    expect(await app.dayStreak()).toBe(before.streak + 1);
    expect(await app.xp()).toBe(after);
  });

  test('the quick-log sheet logs a habit from anywhere @desktop', async ({ page, app }) => {
    await app.startDemo();
    const before = await app.ringCount();
    await page.getByRole('button', { name: 'Quick log' }).click();
    const sheet = page.getByRole('dialog', { name: 'Quick log' });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('checkbox', { name: 'Done: Track spending' }).click();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(app.ring).toHaveAccessibleName(`${before.done + 1} of ${before.total} habits done today`);
  });
});
