import type { Page } from '@playwright/test';
import { expect, test, uniqueEmail } from './support/fixtures';
import { signInLinkFor } from './support/mail';
import { stubPublishers } from './support/media';

/** In "Continue listening", half way through. */
const IN_PROGRESS = 'Music and Your Mind';
/** First in the queue and never played: it starts at zero, inside the few minutes of stubbed audio. */
const EPISODE = 'If You’ve Been Blessed, Be A Blessing | Pretend Today Is The End';

/** The row of `EPISODE` in "Up next": tapping it plays the episode. */
function queued(page: Page) {
  return page
    .getByRole('main')
    .getByRole('button', { name: new RegExp(`^${EPISODE.replace(/[|]/g, '\\$&')}`) });
}

function progressSaved(page: Page) {
  return page.waitForResponse(
    (response) =>
      /\/api\/v1\/podcasts\/progress\//.test(response.url()) && response.request().method() === 'PUT',
  );
}

/**
 * Artwork and audio belong to the publishers: `stubPublishers` answers for them (one pixel, silence),
 * so these tests run without the outside world. The directory search goes from the API to iTunes and
 * cannot be stubbed from the browser; that one test skips itself when the directory does not answer.
 */
test.describe('Learn', () => {
  test('the demo opens Learn with listening in progress, a queue and followed shows @desktop', async ({
    page,
    app,
  }) => {
    const asked = await stubPublishers(page);
    await app.startDemo();
    await app.goToTab('Learn');

    const today = page.getByRole('region', { name: 'Listening today' });
    await expect(today.getByRole('progressbar', { name: /^\d+ of 15 min$/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Continue listening' })).toBeVisible();
    await expect(page.getByRole('heading', { name: IN_PROGRESS })).toBeVisible();
    await expect(page.getByRole('progressbar', { name: /^\d+:\d+ of \d+:\d+:\d+$/ }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Up next' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Remove .+ from the queue$/ })).toHaveCount(3);
    await expect(page.getByRole('link', { name: 'Huberman Lab' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'The Daily Stoic' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Topics' }).getByRole('button')).toHaveCount(12);

    // Covers come straight from the publishers, never through the API.
    await expect.poll(() => asked.images.length).toBeGreaterThan(0);
    await app.expectAccessible('Learn');
  });

  test('an episode plays from the publisher, the player follows across tabs, and pausing saves the position', async ({
    page,
    app,
  }) => {
    const asked = await stubPublishers(page);
    await app.startDemo();
    await app.goToTab('Learn');

    await queued(page).click();
    const mini = page.getByRole('button', { name: 'Open the player' });
    await expect(mini).toContainText(EPISODE);
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
    // The audio is the publisher's file: one media request, to a host that is not ours.
    await expect.poll(() => asked.audio.length).toBe(1);
    expect(new URL(asked.audio[0]!).host).not.toBe(new URL(page.url()).host);
    await expect
      .poll(() => page.evaluate(() => navigator.mediaSession.metadata?.title ?? null))
      .toBe(EPISODE);

    // The player stays while the user moves around the app.
    await app.goToTab('Today');
    await expect(mini).toBeVisible();
    await expect(page.getByRole('button', { name: 'Quick log' })).toBeInViewport();
    await app.expectAccessible('Today with the mini player');

    // The full player: scrubber, speed, skip, queue.
    await mini.click();
    const player = page.getByRole('dialog', { name: 'Now playing' });
    await expect(player.getByRole('heading', { name: EPISODE })).toBeVisible();
    const scrubber = player.getByRole('slider', { name: 'Position in the episode' });
    await expect(scrubber).toBeVisible();
    await app.expectAccessible('player sheet');

    await player.getByRole('button', { name: 'Playback speed, now 1×' }).click();
    await expect(player.getByRole('button', { name: /^Playback speed, now (?!1×)/ })).toBeVisible();
    const before = Number(await scrubber.getAttribute('aria-valuenow'));
    await player.getByRole('button', { name: 'Forward 30 seconds' }).click();
    await expect
      .poll(async () => Number(await scrubber.getAttribute('aria-valuenow')))
      .toBeGreaterThanOrEqual(before + 25);

    // Pausing reports where the user stopped, with a key that makes the report safe to repeat.
    const [saved] = await Promise.all([
      progressSaved(page),
      player.getByRole('button', { name: 'Pause' }).click(),
    ]);
    expect(saved.status()).toBeLessThan(300);
    expect(saved.request().headers()['idempotency-key']).toBeTruthy();
    const report = saved.request().postDataJSON() as { positionSeconds: number; listenedSeconds: number };
    expect(report.positionSeconds).toBeGreaterThanOrEqual(30);
    // Skipping ahead is not listening: only the seconds that really played count.
    expect(report.listenedSeconds).toBeLessThan(30);
    await expect(player.getByRole('button', { name: 'Play', exact: true })).toBeVisible();

    // After a reload the mini player is back, paused, on the same episode.
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(mini).toContainText(EPISODE);
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Stop and close the player' }).click();
    await expect(mini).toHaveCount(0);
  });

  test('a minute of listening feeds the Learn habit, in Learn and in Today', async ({ page, app }) => {
    test.setTimeout(150_000);
    await stubPublishers(page, 240);
    await app.startDemo();
    await expect(page.getByRole('img', { name: '0 of 15 min' })).toBeVisible();
    const before = await app.xp();

    await app.goToTab('Learn');
    await queued(page).click();
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
    // Real time: listened seconds come from the clock while audio is really playing.
    await page.waitForTimeout(63_000);
    const [saved] = await Promise.all([
      progressSaved(page),
      page.getByRole('button', { name: 'Pause', exact: true }).click(),
    ]);
    expect(saved.status()).toBeLessThan(300);

    await expect(
      page.getByRole('region', { name: 'Listening today' }).getByRole('progressbar', { name: '1 of 15 min' }),
    ).toBeVisible({ timeout: 15_000 });
    await app.goToTab('Today');
    await expect(page.getByRole('img', { name: '1 of 15 min' })).toBeVisible();
    // Not done yet (15 minutes is the target), so no XP was paid for it.
    expect(await app.xp()).toBe(before);

    const day = await page.evaluate(() => new Intl.DateTimeFormat('en-CA').format(new Date()));
    const today = (await page.evaluate(
      (value) => fetch(`/api/v1/today?day=${value}`).then((response) => response.json()),
      day,
    )) as { habits: Array<{ systemKey: string | null; today: { value: number; status: string } }> };
    expect(today.habits.find((habit) => habit.systemKey === 'learn')!.today).toMatchObject({
      value: 1,
      status: 'partial',
    });
  });

  test('the queue can be reordered and trimmed, and the order is kept', async ({ page, app }) => {
    await stubPublishers(page);
    await app.startDemo();
    await app.goToTab('Learn');
    const queue = page.getByRole('button', { name: /^Remove .+ from the queue$/ });
    await expect(queue).toHaveCount(3);
    const titles = async () =>
      (
        await queue.evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label') ?? ''))
      ).map((label) => label.replace(/^Remove (.+) from the queue$/, '$1'));
    const [first, second, third] = await titles();

    await page.getByRole('button', { name: `Move ${second} up` }).click();
    await expect.poll(titles).toEqual([second, first, third]);
    await page.getByRole('button', { name: `Remove ${first} from the queue` }).click();
    await expect.poll(titles).toEqual([second, third]);

    await page.reload();
    await expect(queue).toHaveCount(2);
    expect(await titles()).toEqual([second, third]);
    const stored = (await page.evaluate(() =>
      fetch('/api/v1/podcasts/queue').then((response) => response.json()),
    )) as unknown[];
    expect(stored).toHaveLength(2);
  });

  test('a show page lists its episodes and follows or unfollows the show', async ({ page, app }) => {
    await stubPublishers(page);
    await app.startDemo();
    await app.goToTab('Learn');
    await page.getByRole('link', { name: 'The Daily Stoic' }).click();
    await page.waitForURL(/\/learn\/shows\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { name: 'The Daily Stoic' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Episodes' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Play / }).first()).toBeVisible({ timeout: 20_000 });
    await app.expectAccessible('show page');

    const following = page.getByRole('button', { name: 'Following' });
    await following.click();
    await expect(page.getByRole('button', { name: 'Follow', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Learn', exact: true }).first().click();
    await page.waitForURL('**/learn');
    await expect(page.getByRole('link', { name: 'Huberman Lab' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'The Daily Stoic' })).toHaveCount(0);
    const follows = (await page.evaluate(() =>
      fetch('/api/v1/podcasts/follows').then((response) => response.json()),
    )) as unknown[];
    expect(follows).toHaveLength(3);
  });

  test('searching the directory finds shows (needs the iTunes directory)', async ({ page, app }) => {
    await stubPublishers(page);
    await app.startDemo();
    await app.goToTab('Learn');
    await page.getByRole('searchbox', { name: 'Search podcasts' }).fill('stoic');
    // The search is in the address, so coming back from a show returns to the same results.
    await expect(page).toHaveURL(/[?&]q=stoic/);
    await expect(page.getByRole('heading', { name: 'Results for “stoic”' })).toBeVisible();
    // The answer comes from iTunes through the API: it may take a while, or not come at all.
    const shows = page.getByRole('main').getByRole('link').filter({ hasText: /stoic/i });
    const unavailable = page.getByText(/The directory did not answer|The podcast directory did not answer/);
    await expect(shows.or(unavailable).first()).toBeVisible({ timeout: 45_000 });
    test.skip(await unavailable.first().isVisible(), 'The iTunes directory did not answer from here');
    // A show the user already follows says so in the results.
    await expect(page.getByRole('button', { name: 'Following: The Daily Stoic' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await app.expectAccessible('search results');
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(page.getByRole('heading', { name: 'Continue listening' })).toBeVisible();
  });

  test('a new account is told what Learn is for and where to start', async ({ page, app, baseURL }) => {
    await stubPublishers(page);
    const email = uniqueEmail('learn');
    await page.goto('/');
    await page.getByRole('link', { name: 'Sign in with e-mail' }).click();
    await page.getByLabel('E-mail').fill(email);
    await page.getByRole('button', { name: 'Send the link' }).click();
    await expect(page.getByText('Check your inbox')).toBeVisible();
    await page.goto(await signInLinkFor(email, baseURL!));
    await page.getByRole('button', { name: 'Later' }).click();
    await app.goToTab('Learn');
    await expect(page.getByText('Listening that counts')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Browse self-improvement' })).toBeVisible();
    await app.expectAccessible('Learn, empty');
  });
});
