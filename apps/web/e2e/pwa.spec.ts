import { expect, test } from './support/fixtures';

interface Manifest {
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  display: string;
  theme_color: string;
  background_color: string;
  icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
}

test.describe('Installable, offline-capable, behind the edge', () => {
  test('the manifest meets the install criteria and its icons exist', async ({ page, request }) => {
    await page.goto('/');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBeTruthy();
    const response = await request.get(href!);
    expect(response.ok()).toBe(true);
    const manifest = (await response.json()) as Manifest;

    expect(manifest.name).toBe('Ascend');
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/today');
    expect(manifest.scope).toBe('/');
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i);

    const sizes = manifest.icons
      .filter((icon) => (icon.purpose ?? 'any') === 'any')
      .map((icon) => icon.sizes);
    expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable' && icon.sizes === '512x512')).toBe(true);
    for (const icon of manifest.icons) {
      const image = await request.get(`/${icon.src.replace(/^\//, '')}`);
      expect(image.ok(), icon.src).toBe(true);
      expect(image.headers()['content-type']).toBe(icon.type);
    }
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
    await expect(page.locator('meta[name="theme-color"]')).toHaveCount(1);
  });

  test("Chrome's own installability check finds nothing missing", async ({ page, context }) => {
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready);
    const devtools = await context.newCDPSession(page);
    const { installabilityErrors } = await devtools.send('Page.getInstallabilityErrors');
    // A test browser profile is "incognito" to Chrome; that is about the profile, not about the app.
    const errors = installabilityErrors.map((error) => error.errorId).filter((id) => id !== 'in-incognito');
    expect(errors).toEqual([]);
  });

  test('the service worker takes control and serves the app with no network', async ({
    page,
    app,
    context,
  }) => {
    await app.startDemo();
    await app.returnAsInstalled();
    const precached = await page.evaluate(async () => {
      const names = await caches.keys();
      const precache = names.find((name) => name.includes('precache'));
      return precache ? (await (await caches.open(precache)).keys()).length : 0;
    });
    expect(precached).toBeGreaterThan(5);

    await context.setOffline(true);
    await page.reload();
    // The shell from the precache, the day from the last good copy of the API read.
    await expect(app.ring).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Offline' })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Done: Track spending' })).toBeVisible();

    // A lazy screen that was never opened on this device still renders (its chunk is precached) and
    // says honestly that its data is not here yet; one tap brings it once the connection is back.
    await app.goToTab('Habits');
    await expect(page.getByRole('heading', { name: 'Habits', level: 1 })).toBeVisible();
    await expect(page.getByText('No connection. Check the network and try again.')).toBeVisible();
    await context.setOffline(false);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('button', { name: 'Edit Drink water' })).toBeVisible();
  });

  test('the edge answers with the security headers of the distribution, and nothing violates the policy', async ({
    page,
    app,
    request,
  }) => {
    const shell = await request.get('/today');
    expect(shell.headers()['content-type']).toContain('text/html');
    expect(shell.headers()['cache-control']).toBe('no-cache');
    expect(shell.headers()['x-content-type-options']).toBe('nosniff');
    expect(shell.headers()['x-frame-options']).toBe('DENY');
    const csp = shell.headers()['content-security-policy'] ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toMatch(/script-src 'self' 'sha256-[A-Za-z0-9+/=]+'/);
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);

    // Walk the app under that policy; the page watch of the fixtures fails the test on any violation.
    await app.startDemo();
    await page.getByRole('checkbox', { name: 'Done: Track spending' }).click();
    for (const tab of ['Goals', 'Habits', 'Insights', 'Learn', 'Today'] as const) await app.goToTab(tab);
    await app.openProfile();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('the API cannot be reached around the edge', async ({ request }) => {
    const direct = process.env.E2E_API_DIRECT_URL!;
    // What a visitor does through the edge works...
    expect((await request.get('/api/v1/health')).status()).toBe(200);
    // ...and the same request sent straight to the API, from another machine's point of view, is refused.
    const refused = await request.post(`${direct}/api/v1/auth/demo`, {
      headers: { 'X-Requested-With': 'ascend', 'X-Forwarded-For': '203.0.113.50' },
      data: { timezone: 'UTC', locale: 'en' },
    });
    expect(refused.status()).toBe(403);
    expect(refused.headers()['content-type']).toContain('application/problem+json');
    expect(await refused.json()).toMatchObject({ code: 'forbidden' });
    expect((await request.get(`${direct}/api/docs`)).status()).toBe(403);
  });

  test('API answers are never cacheable and the session cookie is locked down', async ({
    page,
    app,
    context,
  }) => {
    const answered = page.waitForResponse((response) => response.url().endsWith('/api/v1/auth/demo'));
    await app.startDemo();
    const response = await answered;
    expect(response.headers()['cache-control']).toBe('no-store');
    expect(response.headers()['x-content-type-options']).toBe('nosniff');
    expect(response.headers()['x-powered-by']).toBeUndefined();
    const cookie = (await context.cookies()).find((candidate) => candidate.name === 'ascend_sid')!;
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' });
    expect(cookie.value.length).toBeGreaterThanOrEqual(43);
  });
});
