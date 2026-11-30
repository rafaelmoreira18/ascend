import { expect, test } from './support/fixtures';

interface TodayBody {
  progress: { xp: number };
  habits: Array<{ name: string; today: { status: string; value: number; xpAwarded: number } }>;
}

test.describe('Offline', () => {
  test('habits checked offline are queued, sent once when the connection returns, and survive a reload', async ({
    page,
    app,
    context,
  }) => {
    await app.startDemo();
    await app.returnAsInstalled();
    const before = { ring: await app.ringCount(), xp: await app.xp() };

    const writes: Array<{
      url: string;
      key: string | undefined;
      status: number;
      replayed: string | undefined;
    }> = [];
    page.on('response', (response) => {
      if (response.request().method() !== 'PUT' || !/\/logs\//.test(response.url())) return;
      writes.push({
        url: new URL(response.url()).pathname,
        key: response.request().headers()['idempotency-key'],
        status: response.status(),
        replayed: response.headers()['idempotency-replayed'],
      });
    });

    await context.setOffline(true);

    // Three kinds of input while offline; the count habit takes five taps that must travel as one write.
    await page.getByRole('checkbox', { name: 'Done: Track spending' }).click();
    await page.getByRole('button', { name: 'I held: No added sugar' }).click();
    const water = page.getByRole('button', { name: /^Add 1 glasses to Drink water/ });
    for (let tap = 0; tap < 5; tap += 1) await water.click();

    // The screen moved at once and says what is pending.
    await expect(app.ring).toHaveAccessibleName(
      `${before.ring.done + 3} of ${before.ring.total} habits done today`,
    );
    const optimistic = await app.xp();
    expect(optimistic).toBeGreaterThan(before.xp);
    await expect(page.getByRole('status').filter({ hasText: '3 changes waiting' })).toBeVisible();
    expect(writes.filter((write) => write.status === 200)).toHaveLength(0);

    // A reload while still offline: the shell comes from the service worker, the queue from IndexedDB.
    await page.reload();
    await expect(page.getByRole('status').filter({ hasText: '3 changes waiting' })).toBeVisible();

    await context.setOffline(false);
    await expect(page.getByRole('status').filter({ hasText: /waiting|Saving/ })).toHaveCount(0, {
      timeout: 20_000,
    });

    // Exactly one accepted write per habit, each with its own key, none of them a replay.
    const accepted = writes.filter((write) => write.status === 200);
    expect(accepted).toHaveLength(3);
    expect(new Set(accepted.map((write) => write.url)).size).toBe(3);
    expect(new Set(accepted.map((write) => write.key)).size).toBe(3);
    expect(accepted.every((write) => write.key && !write.replayed)).toBe(true);

    await page.reload();
    await expect(app.ring).toHaveAccessibleName(
      `${before.ring.done + 3} of ${before.ring.total} habits done today`,
    );
    expect(await app.xp()).toBe(optimistic);
    await expect(page.getByRole('checkbox', { name: 'Done: Track spending' })).toBeChecked();
    await expect(page.getByRole('button', { name: 'I held: No added sugar' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('img', { name: '8 of 8 glasses' })).toBeVisible();

    // The server's own account of the day: each habit awarded once.
    const day = (await page.evaluate(async () => {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date());
      return (await fetch(`/api/v1/today?day=${today}`)).json();
    })) as TodayBody;
    expect(day.progress.xp).toBe(optimistic);
    const byName = (name: string) => day.habits.find((habit) => habit.name === name)!.today;
    expect(byName('Track spending')).toMatchObject({ status: 'done' });
    expect(byName('No added sugar')).toMatchObject({ status: 'done' });
    expect(byName('Drink water')).toMatchObject({ status: 'done', value: 8 });
    expect(day.progress.xp - before.xp).toBe(
      byName('Track spending').xpAwarded +
        byName('No added sugar').xpAwarded +
        byName('Drink water').xpAwarded,
    );
  });

  test('a write whose answer was lost is retried with the same key and not applied twice', async ({
    page,
    app,
  }) => {
    await app.startDemo();
    const before = await app.xp();

    // The API executes the first attempt, but the answer never reaches the browser.
    const keys: string[] = [];
    let dropped = false;
    await page.route(/\/api\/v1\/habits\/[^/]+\/logs\//, async (route) => {
      keys.push(route.request().headers()['idempotency-key'] ?? '');
      if (!dropped) {
        dropped = true;
        await route.fetch();
        await route.abort('connectionreset');
        return;
      }
      await route.continue();
    });

    const replayed = page.waitForResponse(
      (response) => /\/logs\//.test(response.url()) && response.headers()['idempotency-replayed'] === 'true',
      { timeout: 30_000 },
    );
    await page.getByRole('checkbox', { name: 'Done: Track spending' }).click();
    // Coming back to the app is one of the moments the queue retries.
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await replayed;

    expect(keys.length).toBeGreaterThanOrEqual(2);
    expect(new Set(keys).size).toBe(1);
    await expect(page.getByRole('status').filter({ hasText: /waiting|Saving/ })).toHaveCount(0);
    await page.unroute(/\/api\/v1\/habits\/[^/]+\/logs\//);
    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'Done: Track spending' })).toBeChecked();
    const after = await app.xp();
    expect(after).toBeGreaterThan(before);
    expect(after - before).toBeLessThanOrEqual(35);
  });

  test('the very first visit already survives an offline reload', async ({ page, app, context }) => {
    // The worker claims the page that installed it (`clientsClaim`) and the page then asks its reads
    // again through it (src/app/pwa.ts): a visitor who opens the demo and loses the connection before
    // navigating anywhere still gets the day back on reload.
    await app.startDemo();
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    // No navigation in between: the session and the day reach the cache from this very first page.
    await expect
      .poll(() =>
        page.evaluate(async () =>
          (await caches.has('ascend-api'))
            ? (await (await caches.open('ascend-api')).keys()).map((request) => new URL(request.url).pathname)
            : [],
        ),
      )
      .toEqual(expect.arrayContaining(['/api/v1/me', '/api/v1/today']));
    await context.setOffline(true);
    await page.reload();
    await expect(app.ring).toBeVisible();
  });
});
