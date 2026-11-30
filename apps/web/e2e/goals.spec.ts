import type { Locator, Page } from '@playwright/test';
import { expect, test, uniqueEmail } from './support/fixtures';
import { signInLinkFor } from './support/mail';

/** Walks the assessment: `scores` gives the areas to change (taps on "One less" from the starting value). */
async function rateEveryArea(dialog: Locator, lower: Record<string, number> = {}): Promise<void> {
  for (let area = 0; area < 20; area += 1) {
    const name = (await dialog.getByRole('heading', { level: 2 }).innerText()).trim();
    for (let tap = 0; tap < (lower[name] ?? 0); tap += 1) {
      await dialog.getByRole('button', { name: 'One less' }).click();
    }
    const next = dialog.getByRole('button', { name: /^(Next area|See my wheel)$/ });
    const last = (await next.innerText()).includes('See my wheel');
    await next.click();
    if (last) return;
    await expect(dialog.getByRole('heading', { level: 2 })).not.toHaveText(name);
  }
  throw new Error('The assessment never reached its review');
}

/** A goal's card in the list of Goals (other screens link to goals too). */
function goalCard(page: Page, title: RegExp): Locator {
  return page.getByRole('region', { name: 'Goals', exact: true }).getByRole('link', { name: title });
}

async function signUp(page: Page, baseURL: string): Promise<string> {
  const email = uniqueEmail('newcomer');
  await page.goto('/');
  await page.getByRole('link', { name: 'Sign in with e-mail' }).click();
  await page.getByLabel('E-mail').fill(email);
  await page.getByRole('button', { name: 'Send the link' }).click();
  await expect(page.getByText('Check your inbox')).toBeVisible();
  await page.goto(await signInLinkFor(email, baseURL));
  return email;
}

test.describe('Life Wheel and goals', () => {
  test('a new member assesses the wheel, sets a goal in a low area, adds a task and finds it in Today', async ({
    page,
    app,
    baseURL,
  }) => {
    test.slow();
    await signUp(page, baseURL!);

    // The first screen of a new account is the first step of the loop.
    await page.waitForURL('**/welcome');
    await expect(page.getByRole('heading', { name: 'Start with where you are' })).toBeVisible();
    await app.expectAccessible('welcome');
    await page.getByRole('button', { name: 'Assess my Life Wheel' }).click();

    const assessment = page.getByRole('dialog', { name: 'Life Wheel assessment' });
    await expect(assessment.getByRole('progressbar', { name: 'Area 1 of 11' })).toBeVisible();
    await expect(assessment.getByText('Your first rating of this area.')).toBeVisible();
    await app.expectAccessible('assessment, one area');
    // Two areas clearly below the rest: they are the ones the app must point at.
    await rateEveryArea(assessment, { Financial: 4, Leisure: 3 });

    await expect(assessment.getByRole('heading', { name: 'Your wheel today' })).toBeVisible();
    await app.expectAccessible('assessment review');
    await assessment.getByLabel('A note to your future self (optional)').fill('Starting point.');
    await assessment.getByRole('button', { name: /^Save assessment · \+30 XP$/ }).click();

    await expect(assessment.getByText('Your wheel is saved')).toBeVisible();
    await expect(assessment.getByText('+30 XP')).toBeVisible();
    const focus = assessment.getByRole('region', { name: 'Where to focus' });
    await expect(focus.getByText('Financial')).toBeVisible();
    await expect(focus.getByText('Leisure')).toBeVisible();
    await app.expectAccessible('assessment saved');

    // From the lowest area straight into a goal that already knows where it belongs.
    await focus
      .getByRole('listitem')
      .filter({ hasText: 'Financial' })
      .getByRole('button', { name: 'Set a goal here' })
      .click();
    const form = page.getByRole('dialog', { name: 'New goal' });
    await expect(form.getByText('In Financial')).toBeVisible();
    await app.expectAccessible('goal form');

    // A goal without a result or a purpose is refused, with the reason next to the field.
    await form.getByLabel('What do you want?').fill('Three months of expenses saved');
    await form.getByRole('button', { name: 'Create goal' }).click();
    await expect(form.getByText('Say what done looks like.')).toBeVisible();
    await expect(form.getByText('Write why it matters. It is the part that keeps you going.')).toBeVisible();
    await form.getByLabel('How will you know you got there?').fill('R$ 15,000 in a separate account.');
    await form.getByLabel('Why does it matter?').fill('To choose my work without fear.');
    await form.getByRole('button', { name: 'Create goal' }).click();

    // The goal page: purpose quoted, no tasks yet, progress at zero.
    await page.waitForURL(/\/goals\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { name: 'Three months of expenses saved' })).toBeVisible();
    await expect(page.getByText('“To choose my work without fear.”')).toBeVisible();
    await expect(
      page.getByText('No tasks yet. Break the result into steps you can finish in one sitting.'),
    ).toBeVisible();
    await app.expectAccessible('goal page, empty');

    // Two tasks; one is due today.
    const tasks = page.getByRole('region', { name: 'Tasks' });
    await tasks.getByRole('textbox', { name: 'New task' }).fill('Open the savings account');
    await tasks.getByRole('button', { name: 'Add task' }).click();
    await expect(tasks.getByRole('checkbox', { name: 'Task done: Open the savings account' })).toBeVisible();
    await tasks.getByRole('textbox', { name: 'New task' }).fill('Automate the transfer');
    await tasks.getByRole('button', { name: 'Add task' }).click();
    await expect(tasks.getByRole('checkbox', { name: 'Task done: Automate the transfer' })).toBeVisible();

    await tasks.getByRole('button', { name: 'Edit task: Open the savings account' }).click();
    const sheet = page.getByRole('dialog', { name: 'Edit task' });
    const today = await page.evaluate(() => new Intl.DateTimeFormat('en-CA').format(new Date()));
    await sheet.getByLabel('Due date').fill(today);
    await app.expectAccessible('task sheet');
    await sheet.getByRole('button', { name: 'Save' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole('progressbar', { name: '0 of 2 tasks done' })).toBeVisible();

    // Today: the wheel's XP is there, and so is the task that is due, ready to be checked.
    await app.goToTab('Today');
    expect(await app.xp()).toBe(30);
    const due = page.getByRole('region', { name: 'Tasks due' });
    await expect(due.getByText('Open the savings account')).toBeVisible();
    await expect(due.getByText('Automate the transfer')).toHaveCount(0);
    await due.getByRole('checkbox', { name: 'Task done: Open the savings account' }).click();
    await expect.poll(() => app.xp()).toBe(45);

    // The goal moved, and the server agrees after a reload.
    await app.goToTab('Goals');
    await expect(page.getByRole('progressbar', { name: '1 of 2 tasks done' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('progressbar', { name: '1 of 2 tasks done' })).toBeVisible();
    await expect(
      page
        .getByRole('region', { name: 'Financial' })
        .getByRole('link', { name: /Three months of expenses saved/ }),
    ).toBeVisible();
    const me = await page.evaluate(() => fetch('/api/v1/me').then((response) => response.json()));
    expect(me).toMatchObject({ onboarded: true });
    expect(me.progress.xp).toBe(45);
  });

  test('"Later" skips the welcome for this visit only', async ({ page, app, baseURL }) => {
    await signUp(page, baseURL!);
    await page.waitForURL('**/welcome');
    await page.getByRole('button', { name: 'Later' }).click();
    await page.waitForURL('**/today');
    await expect(app.ring).toBeVisible();
    // Asked again on the next visit, not on the next screen.
    await app.goToTab('Habits');
    await app.goToTab('Today');
    expect(new URL(page.url()).pathname).toBe('/today');
  });

  test('the demo opens Goals on a wheel with history and goals grouped by area @desktop', async ({
    page,
    app,
  }) => {
    await app.startDemo();
    await app.goToTab('Goals');
    const wheel = page.getByRole('region', { name: 'Life Wheel' });
    await expect(wheel.getByRole('img', { name: /Your Life Wheel/ })).toBeVisible();
    // The chart has a text alternative: the same numbers as a table.
    await expect(wheel.getByRole('row', { name: /^Health \d+\/10 \d+\/10$/ })).toBeAttached();
    await expect(wheel.getByText('Where a goal would help most')).toBeVisible();
    await expect(wheel.getByRole('button', { name: /Set a goal here/ })).toHaveCount(2);

    const goals = page.getByRole('region', { name: 'Goals', exact: true });
    await expect(
      goals.getByRole('region', { name: 'Health' }).getByRole('link', { name: /Run a 10K/ }),
    ).toBeVisible();
    await expect(goals.getByRole('link')).toHaveCount(4);
    await app.expectAccessible('Goals');
  });

  test('checking a task on the goal page moves its progress and the XP; unchecking takes it back', async ({
    page,
    app,
  }) => {
    await app.startDemo();
    const before = await app.xp();
    await app.goToTab('Goals');
    await goalCard(page, /Run a 10K/).click();
    await expect(page.getByRole('progressbar', { name: '4 of 7 tasks done' })).toBeVisible();
    await app.expectAccessible('goal page');

    const task = page.getByRole('checkbox', { name: 'Task done: Long run: 8 km' });
    await task.click();
    await expect(task).toBeChecked();
    await expect(page.getByRole('progressbar', { name: '5 of 7 tasks done' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('progressbar', { name: '5 of 7 tasks done' })).toBeVisible();

    // It left Today's list of what is due, and its XP is in the total.
    await page.getByRole('link', { name: 'Goals', exact: true }).first().click();
    await app.goToTab('Today');
    expect(await app.xp()).toBe(before + 15);

    await app.goToTab('Goals');
    await goalCard(page, /Run a 10K/).click();
    await page.getByRole('checkbox', { name: 'Task done: Long run: 8 km' }).click();
    await expect(page.getByRole('progressbar', { name: '4 of 7 tasks done' })).toBeVisible();
    await app.goToTab('Today');
    await expect.poll(() => app.xp()).toBe(before);
    await expect(page.getByRole('region', { name: 'Tasks due' }).getByText('Long run: 8 km')).toBeVisible();
  });

  test('achieving a goal awards its XP, and reopening takes it back', async ({ page, app }) => {
    await app.startDemo();
    const before = await app.xp();
    await app.goToTab('Goals');
    await goalCard(page, /Read 12 books this year/).click();
    await page.getByRole('button', { name: 'Mark as achieved · +200 XP' }).click();
    await app.dismissCelebration();
    await expect(page.getByRole('button', { name: 'Reopen goal' })).toBeVisible({ timeout: 15_000 });
    await app.dismissCelebration();

    await app.goToTab('Today');
    await app.dismissCelebration();
    expect(await app.xp()).toBe(before + 200);

    await app.goToTab('Goals');
    await page
      .getByRole('radiogroup', { name: 'Goals by status' })
      .or(page.getByRole('tablist', { name: 'Goals by status' }))
      .getByText(/^Achieved · 1$/)
      .click();
    await goalCard(page, /Read 12 books this year/).click();
    await page.getByRole('button', { name: 'Reopen goal' }).click();
    await expect(page.getByRole('button', { name: 'Mark as achieved · +200 XP' })).toBeVisible();
    await app.goToTab('Today');
    await expect.poll(() => app.xp()).toBe(before);
  });

  test('assessing again the same day replaces the assessment instead of adding one', async ({
    page,
    app,
  }) => {
    await app.startDemo();
    const before = await app.xp();
    await app.goToTab('Goals');
    await page.getByRole('button', { name: 'Assess again' }).click();
    const assessment = page.getByRole('dialog', { name: 'Life Wheel assessment' });
    await expect(assessment.getByText(/^Last time: \d+/)).toBeVisible();
    await rateEveryArea(assessment, { Health: 2 });
    await assessment.getByRole('button', { name: /^Save assessment/ }).click();
    await expect(assessment.getByText('Your wheel is saved')).toBeVisible();
    await assessment.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('region', { name: 'Life Wheel' }).getByText('Assessed today')).toBeVisible();

    // Again, on the same day: the wheel changes, the XP of an assessment is awarded once.
    await page.getByRole('button', { name: 'Assess again' }).click();
    await rateEveryArea(assessment, { Health: 1 });
    await assessment.getByRole('button', { name: /^Save assessment/ }).click();
    await expect(assessment.getByText('Your wheel is saved')).toBeVisible();
    await assessment.getByRole('button', { name: 'Close' }).click();
    const list = await page.evaluate(() =>
      fetch('/api/v1/wheel-assessments').then((response) => response.json()),
    );
    expect(list).toHaveLength(4);
    const me = await page.evaluate(() => fetch('/api/v1/me').then((response) => response.json()));
    expect(me.progress.xp).toBe(before + 30);
  });

  test('the XP of an assessment shows in Today without a reload', async ({ page, app }) => {
    // The XP of the account is part of the cached day as well as of the session: an assessment saved
    // in Goals must move the hero of a Today that was already loaded (src/api/progress.ts).
    await app.startDemo();
    const before = await app.xp();
    await app.goToTab('Goals');
    await page.getByRole('button', { name: 'Assess again' }).click();
    const assessment = page.getByRole('dialog', { name: 'Life Wheel assessment' });
    await rateEveryArea(assessment);
    await assessment.getByRole('button', { name: /^Save assessment/ }).click();
    await expect(assessment.getByText('Your wheel is saved')).toBeVisible();
    await assessment.getByRole('button', { name: 'Close' }).click();
    await app.goToTab('Today');
    await expect.poll(() => app.xp(), { timeout: 8_000 }).toBe(before + 30);
  });
});
