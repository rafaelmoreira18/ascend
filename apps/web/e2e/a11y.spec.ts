import { expect, test } from './support/fixtures';

/**
 * Every screen of the product through axe-core (WCAG 2.1 A and AA plus best practices): no serious or
 * critical violation. The screens of a tab are covered here as soon as the tab has them; flows that
 * need set-up of their own (a goal page, the player) are checked inside their feature's spec.
 */
test.describe('Accessibility', () => {
  test('public screens: landing, sign-in, link errors, not found @desktop', async ({ page, app }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Try the demo' })).toBeVisible();
    await app.expectAccessible('landing');

    await page.getByRole('link', { name: 'Sign in with e-mail' }).click();
    await expect(page.getByLabel('E-mail')).toBeVisible();
    await app.expectAccessible('sign-in');
    await page.getByRole('button', { name: 'Send the link' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await app.expectAccessible('sign-in with an error');

    await page.goto('/auth/link');
    await expect(page.getByText('This link is incomplete')).toBeVisible();
    await app.expectAccessible('incomplete link');

    await page.goto('/no-such-page');
    await expect(page.getByText('Nothing at this address')).toBeVisible();
    await app.expectAccessible('not found');
  });

  test('Today, with its sheets, in the dark theme @desktop', async ({ page, app }) => {
    await app.startDemo();
    await app.expectAccessible('Today');

    await page.getByRole('checkbox', { name: 'Done: Track spending' }).click();
    await page.getByRole('button', { name: 'I slipped: No added sugar' }).click();
    await app.expectAccessible('Today after logging');

    await page.getByRole('button', { name: 'Quick log' }).click();
    await expect(page.getByRole('dialog', { name: 'Quick log' })).toBeVisible();
    await app.expectAccessible('quick-log sheet');
    await page.keyboard.press('Escape');

    const profile = await app.openProfile();
    await app.expectAccessible('profile sheet');
    await profile.getByRole('button', { name: 'Delete account' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await app.expectAccessible('delete confirmation');
  });

  test('Today and Habits in the light theme', async ({ page, app }) => {
    await app.startDemo();
    const profile = await app.openProfile();
    await profile.getByRole('radio', { name: 'Light' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await app.expectAccessible('profile sheet, light');
    await page.keyboard.press('Escape');
    await expect(profile).toBeHidden();
    await app.expectAccessible('Today, light');
    await app.goToTab('Habits');
    await expect(page.getByRole('button', { name: 'Edit Drink water' })).toBeVisible();
    await app.expectAccessible('Habits, light');
  });

  test('Habits: list, kind picker, form, templates, archived @desktop', async ({ page, app }) => {
    await app.startDemo();
    await app.goToTab('Habits');
    await expect(page.getByRole('button', { name: 'Edit Drink water' })).toBeVisible();
    await app.expectAccessible('Habits');

    await page.getByRole('button', { name: 'New habit' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByText('What kind of habit is it?')).toBeVisible();
    await app.expectAccessible('kind picker');
    await sheet.getByRole('button', { name: /^Count/ }).click();
    await expect(sheet.getByLabel('Name')).toBeVisible();
    await app.expectAccessible('habit form');
    await sheet.getByRole('button', { name: 'Create habit' }).click();
    await expect(sheet.getByRole('alert').first()).toBeVisible();
    await app.expectAccessible('habit form with errors');
    await sheet.getByRole('button', { name: 'Back' }).click();
    await sheet.getByRole('button', { name: /Start from a template/ }).click();
    await expect(sheet.getByText('Pick one and make it yours.')).toBeVisible();
    await app.expectAccessible('template library');
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();

    await page.getByRole('button', { name: 'Edit Read' }).click();
    await sheet.getByRole('button', { name: 'Archive habit' }).click();
    await page.getByRole('button', { name: /^Archived \(\d+\)/ }).click();
    await expect(page.getByRole('button', { name: 'Restore Read' })).toBeVisible();
    await app.expectAccessible('Habits with the archived list open');
  });

  for (const tab of ['Goals', 'Insights', 'Learn'] as const) {
    test(`${tab} tab as it first opens @desktop`, async ({ page, app }) => {
      await app.startDemo();
      await app.goToTab(tab);
      await expect(page.getByRole('main')).toBeVisible();
      await page.waitForLoadState('networkidle');
      await app.expectAccessible(tab);
    });
  }

  test('Morning session as it first opens', async ({ page, app }) => {
    await app.startDemo();
    await page.getByRole('link', { name: /Morning session/ }).click();
    await page.waitForURL('**/morning');
    await page.waitForLoadState('networkidle');
    await app.expectAccessible('morning session');
  });

  test('Today in Portuguese', async ({ page, app }) => {
    await app.startDemo();
    const profile = await app.openProfile();
    await profile.getByRole('radio', { name: 'Português' }).click();
    await expect(page.getByRole('heading', { name: 'Perfil' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await app.expectAccessible('Hoje');
  });
});
