import { expect, test } from './support/fixtures';

test.describe('Habits', () => {
  test('create, edit, archive and restore a habit @desktop', async ({ page, app }) => {
    await app.startDemo();
    await app.goToTab('Habits');
    await expect(page.getByRole('button', { name: 'Edit Drink water' })).toBeVisible();

    // Create: kind first, then the fields of that kind.
    await page.getByRole('button', { name: 'New habit' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByText('What kind of habit is it?')).toBeVisible();
    await sheet.getByRole('button', { name: /^Count/ }).click();
    await sheet.getByLabel('Name').fill('Stretch breaks');
    await sheet.getByLabel('Unit').fill('breaks');
    await sheet.getByRole('button', { name: 'Create habit' }).click();
    await expect(page.getByText('Habit created.')).toBeVisible();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole('button', { name: 'Edit Stretch breaks' })).toBeVisible();

    // It is in Today at once, with the control of its kind.
    await app.goToTab('Today');
    await expect(page.getByRole('button', { name: /^Add 1 breaks to Stretch breaks/ })).toBeVisible();

    // Edit: the name changes everywhere; the kind is no longer offered.
    await app.goToTab('Habits');
    await page.getByRole('button', { name: 'Edit Stretch breaks' }).click();
    await expect(sheet.getByText('What kind of habit is it?')).toBeHidden();
    await sheet.getByLabel('Name').fill('Stand up and stretch');
    await sheet.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Habit saved.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit Stand up and stretch' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit Stretch breaks' })).toHaveCount(0);

    // Archive: it leaves the list and Today, and waits under "Archived".
    await page.getByRole('button', { name: 'Edit Stand up and stretch' }).click();
    await sheet.getByRole('button', { name: 'Archive habit' }).click();
    await expect(page.getByText('Habit archived.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit Stand up and stretch' })).toHaveCount(0);
    await app.goToTab('Today');
    await expect(page.getByText('Stand up and stretch')).toHaveCount(0);

    // Restore: back where it was, after a reload too.
    await app.goToTab('Habits');
    await page.getByRole('button', { name: /^Archived \(\d+\)/ }).click();
    await page.getByRole('button', { name: 'Restore Stand up and stretch' }).click();
    await expect(page.getByText('Habit restored.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit Stand up and stretch' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Edit Stand up and stretch' })).toBeVisible();
  });

  test('the form refuses a habit without a name and says why', async ({ page, app }) => {
    await app.startDemo();
    await app.goToTab('Habits');
    await page.getByRole('button', { name: 'New habit' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: /^Build/ }).click();
    await sheet.getByRole('button', { name: 'Create habit' }).click();
    await expect(sheet.getByRole('alert').filter({ hasText: 'Give the habit a name.' })).toBeVisible();
    await expect(sheet).toBeVisible();
  });

  test('a template from the library pre-fills the form', async ({ page, app }) => {
    await app.startDemo();
    await app.goToTab('Habits');
    await page.getByRole('button', { name: 'New habit' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: /Start from a template/ }).click();
    await sheet
      .getByRole('button', { name: /Make the bed|Drink water/ })
      .first()
      .click();
    await expect(sheet.getByLabel('Name')).not.toHaveValue('');
  });

  test('the kind filter narrows the list', async ({ page, app }) => {
    await app.startDemo();
    await app.goToTab('Habits');
    const filter = page
      .getByRole('radiogroup', { name: 'Filter by kind' })
      .or(page.getByRole('tablist', { name: 'Filter by kind' }));
    await filter.getByText('Quit', { exact: true }).click();
    await expect(page.getByRole('button', { name: 'Edit No added sugar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit Drink water' })).toHaveCount(0);
  });
});
