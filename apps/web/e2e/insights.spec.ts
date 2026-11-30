import type { Page } from '@playwright/test';
import { expect, test, uniqueEmail } from './support/fixtures';
import { signInLinkFor } from './support/mail';

/** "191 of 239 scheduled check-ins" as numbers. */
async function checkIns(page: Page): Promise<{ done: number; scheduled: number }> {
  const text = await page
    .getByRole('region', { name: 'Completion' })
    .getByText(/\d+ of \d+ scheduled check-ins/)
    .innerText();
  const [, done, scheduled] = /([\d,.]+) of ([\d,.]+)/.exec(text) ?? [];
  return { done: Number(done?.replace(/\D/g, '')), scheduled: Number(scheduled?.replace(/\D/g, '')) };
}

test.describe('Insights', () => {
  test('the overview agrees with Today and follows the period switch @desktop', async ({ page, app }) => {
    await app.startDemo();
    const streak = await app.dayStreak();
    const levelBar = await page.getByRole('progressbar', { name: /XP to level/ }).getAttribute('aria-label');

    await app.goToTab('Insights');
    const completion = page.getByRole('region', { name: 'Completion' });
    // The ring has a text alternative that carries the same numbers as the visible line.
    await expect(
      completion.getByRole('img', {
        name: /^\d+% of the scheduled habits done in the last 30 days: \d+ of \d+$/,
      }),
    ).toBeVisible();
    const month = await checkIns(page);
    expect(month.scheduled).toBeGreaterThan(100);
    expect(month.done).toBeLessThanOrEqual(month.scheduled);

    // The same streak and the same level as the hero of Today.
    await expect(completion.getByText('Day streak')).toBeVisible();
    await expect(completion.getByRole('progressbar', { name: levelBar! })).toBeVisible();
    const overview = await page.evaluate(() =>
      fetch('/api/v1/insights/overview?days=30').then((response) => response.json()),
    );
    expect(JSON.stringify(overview)).toContain(`"current":${streak}`);

    // 7 and 90 days: other windows, other totals, and the choice is announced as a radio group.
    const period = page.getByRole('radiogroup', { name: 'Period' });
    await expect(period.getByRole('radio', { name: '30 days' })).toBeChecked();
    await period.getByRole('radio', { name: '7 days' }).click();
    await expect(completion.getByRole('img', { name: /in the last 7 days/ })).toBeVisible();
    const week = await checkIns(page);
    expect(week.scheduled).toBeLessThan(month.scheduled);
    await period.getByRole('radio', { name: '90 days' }).click();
    await expect(completion.getByRole('img', { name: /in the last 90 days/ })).toBeVisible();
    const quarter = await checkIns(page);
    expect(quarter.scheduled).toBeGreaterThan(month.scheduled);

    await app.expectAccessible('Insights, 90 days');
  });

  test('a habit checked in Today shows up in Insights at once', async ({ page, app }) => {
    await app.startDemo();
    await app.goToTab('Insights');
    const before = await checkIns(page);
    const xpBefore = await page
      .getByRole('region', { name: 'XP per day' })
      .getByRole('paragraph')
      .first()
      .innerText();

    await app.goToTab('Today');
    const [log] = await Promise.all([
      app.nextLog(),
      page.getByRole('checkbox', { name: 'Done: Track spending' }).click(),
    ]);
    expect(log.status()).toBe(200);

    await app.goToTab('Insights');
    await expect.poll(async () => (await checkIns(page)).done, { timeout: 15_000 }).toBe(before.done + 1);
    await expect(
      page.getByRole('region', { name: 'XP per day' }).getByRole('paragraph').first(),
    ).not.toHaveText(xpBefore);
  });

  test('every chart has a text alternative: XP, the year, the wheel, effort @desktop', async ({
    page,
    app,
  }) => {
    await app.startDemo();
    await app.goToTab('Insights');

    const xp = page.getByRole('region', { name: 'XP per day' });
    await expect(
      xp.getByRole('figure', { name: /XP in the last 30 days, \d+ a day on average\. The best day was/ }),
    ).toBeVisible();
    await expect(xp.getByRole('row').nth(1)).toBeAttached();

    const year = page.getByRole('region', { name: 'Last 12 months' });
    await expect(
      year.getByRole('group', { name: /^\d+ active days, \d+ of them perfect, [\d,]+ XP$/ }),
    ).toBeVisible();

    const wheel = page.getByRole('region', { name: 'Life Wheel over time' });
    await expect(
      wheel.getByRole('img', { name: /^Life Wheel assessed on .+, average \d\.\d out of 10/ }),
    ).toBeVisible();
    await expect(wheel.getByRole('row', { name: /^Health \d+\/10 \d+\/10$/ })).toBeAttached();
    // Three assessments in the demo: the two earlier ones can be laid over the latest.
    const earlier = wheel.getByRole('group', { name: 'Assessments on the chart' }).getByRole('button');
    await expect(earlier).toHaveCount(2);
    await expect(earlier.first()).toHaveAttribute('aria-pressed', 'true');
    await earlier.nth(1).click();
    await expect(earlier.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(wheel.getByRole('listitem', { name: /^Health: from \d+ to \d+$/ })).toBeVisible();

    const effort = page.getByRole('region', { name: 'Effort and satisfaction' });
    await expect(
      effort.getByRole('figure', {
        name: /^Effort per life area in the last 30 days next to its Life Wheel score/,
      }),
    ).toBeVisible();
    await expect(effort.getByRole('listitem')).toHaveCount(11);

    const pace = page.getByRole('region', { name: 'Goals pace' });
    await expect(pace.getByRole('listitem')).toHaveCount(4);
    await expect(
      pace.getByRole('img', { name: /^\d+% done with \d+% of the time gone$/ }).first(),
    ).toBeVisible();
  });

  test('a habit opens its own history', async ({ page, app }) => {
    await app.startDemo();
    await app.goToTab('Insights');
    const habits = page.getByRole('region', { name: 'Habits' });
    await expect(habits.getByRole('listitem')).not.toHaveCount(0);
    await habits.getByRole('button', { name: /^Track spending/ }).click();

    const sheet = page.getByRole('dialog', { name: 'Track spending' });
    await expect(sheet.getByText('Current streak')).toBeVisible();
    await expect(sheet.getByText('Best streak')).toBeVisible();
    await expect(
      sheet.getByRole('img', { name: /^\d+ done, \d+ missed, \d+ slipped in the last 30 days$/ }),
    ).toBeVisible();
    await expect(sheet.getByRole('img', { name: /^Completion by weekday: Monday \d+%/ })).toBeVisible();
    await app.expectAccessible('habit insight sheet');

    // The numbers of the sheet are the ones the API computes for that habit.
    const listed = await page.evaluate(() => fetch('/api/v1/habits').then((response) => response.json()));
    const habit = (listed as Array<{ id: string; name: string; streak: { current: number } }>).find(
      (candidate) => candidate.name === 'Track spending',
    )!;
    await expect(sheet.getByText(new RegExp(`^${habit.streak.current} days?$`)).first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  });

  test('a new account gets an honest empty state with the first action', async ({ page, app, baseURL }) => {
    const email = uniqueEmail('insights');
    await page.goto('/');
    await page.getByRole('link', { name: 'Sign in with e-mail' }).click();
    await page.getByLabel('E-mail').fill(email);
    await page.getByRole('button', { name: 'Send the link' }).click();
    await expect(page.getByText('Check your inbox')).toBeVisible();
    await page.goto(await signInLinkFor(email, baseURL!));
    await page.getByRole('button', { name: 'Later' }).click();
    await page.waitForURL('**/today');

    await app.goToTab('Insights');
    await expect(page.getByRole('heading', { name: 'Your year, one square a day' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No assessment yet' })).toBeVisible();
    await app.expectAccessible('Insights, empty');
    await page.getByRole('button', { name: 'Log today' }).click();
    await page.waitForURL('**/today');
  });
});
