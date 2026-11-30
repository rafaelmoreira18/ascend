import { expect, test } from './support/fixtures';

test.describe('Preferences', () => {
  test('language and theme are saved to the account and survive a reload @desktop', async ({ page, app }) => {
    await app.startDemo();
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme', 'dark');

    const profile = await app.openProfile();
    const saved = () =>
      page.waitForResponse(
        (response) => response.url().endsWith('/api/v1/me') && response.request().method() === 'PATCH',
      );

    const [language] = await Promise.all([
      saved(),
      profile.getByRole('radio', { name: 'Português' }).click(),
    ]);
    expect(((await language.json()) as { locale: string }).locale).toBe('pt-BR');
    await expect(page.getByRole('heading', { name: 'Perfil' })).toBeVisible();
    await expect(html).toHaveAttribute('lang', 'pt-BR');

    const [theme] = await Promise.all([saved(), page.getByRole('radio', { name: 'Claro' }).click()]);
    expect(((await theme.json()) as { theme: string }).theme).toBe('light');
    await expect(html).toHaveAttribute('data-theme', 'light');

    // A reload reads the device first (no flash of the old theme) and the account agrees.
    await page.reload();
    await expect(html).toHaveAttribute('data-theme', 'light');
    await expect(html).toHaveAttribute('lang', 'pt-BR');
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Hoje', exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: /hábitos/ }).first()).toBeVisible();
    const me = await page.evaluate(() => fetch('/api/v1/me').then((response) => response.json()));
    expect(me).toMatchObject({ locale: 'pt-BR', theme: 'light' });
  });

  test('the landing page follows the device language and lets the visitor switch', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Experimentar a demonstração' })).toBeVisible();
    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.getByRole('button', { name: 'Try the demo' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Try the demo' })).toBeVisible();
    await context.close();
  });
});
