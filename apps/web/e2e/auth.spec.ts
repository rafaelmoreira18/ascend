import { expect, test, uniqueEmail } from './support/fixtures';
import { signInLinkFor } from './support/mail';

test.describe('Accounts', () => {
  test('magic link: a new member signs in from the e-mail, and the link works once @desktop', async ({
    page,
    app,
    baseURL,
    context,
  }) => {
    const email = uniqueEmail('member');
    await page.goto('/');
    await page.getByRole('link', { name: 'Sign in with e-mail' }).click();

    // A mistyped address never leaves the device.
    await page.getByLabel('E-mail').fill('not-an-address');
    await page.getByRole('button', { name: 'Send the link' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Enter a valid e-mail address.' })).toBeVisible();

    await page.getByLabel('E-mail').fill(email);
    await page.getByRole('button', { name: 'Send the link' }).click();
    await expect(page.getByText('Check your inbox')).toBeVisible();

    const link = await signInLinkFor(email, baseURL!);
    await page.goto(link);
    // A new member is first offered the Life Wheel assessment; "Later" lets them in.
    await page.waitForURL('**/welcome');
    // The token was in the fragment; it is gone from the address bar once spent.
    expect(page.url()).not.toContain('token=');
    await page.getByRole('button', { name: 'Later' }).click();
    await page.waitForURL('**/today');

    // A new account: nothing seeded, the honest empty state of Today, a member's profile.
    await expect(app.ring).toBeVisible();
    const profile = await app.openProfile();
    await expect(profile.getByText(`Signed in as ${email}`)).toBeVisible();
    await expect(profile.getByText('Keep your data')).toHaveCount(0);
    const me = await page.evaluate(() => fetch('/api/v1/me').then((response) => response.json()));
    expect(me).toMatchObject({ kind: 'member', email, expiresAt: null });

    // The session cookie is not readable by scripts.
    expect(await page.evaluate(() => document.cookie)).not.toContain('ascend_sid');
    const cookie = (await context.cookies()).find((candidate) => candidate.name === 'ascend_sid');
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax' });

    // The same link again, in another browser: refused with the designed message.
    const elsewhere = await context.browser()!.newContext();
    const other = await elsewhere.newPage();
    await other.goto(link);
    await expect(other.getByText('This link has expired')).toBeVisible();
    await expect(other.getByRole('link', { name: 'Send me a new link' })).toBeVisible();
    await elsewhere.close();
  });

  test('keep your data: a guest adds an e-mail and becomes a member with the same data', async ({
    page,
    app,
    baseURL,
  }) => {
    const email = uniqueEmail('upgrade');
    await app.startDemo();
    const guest = await page.evaluate(() => fetch('/api/v1/me').then((response) => response.json()));
    expect(guest.kind).toBe('guest');
    const xp = await app.xp();

    // The banner is the invitation; it opens the profile where the address is asked.
    await page.getByRole('button', { name: 'Keep your data' }).click();
    const profile = page.getByRole('dialog', { name: 'Profile' });
    await profile.getByLabel('E-mail').fill(email);
    await profile.getByRole('button', { name: 'Send me the link' }).click();
    await expect(profile.getByText('Check your inbox')).toBeVisible();

    await page.goto(await signInLinkFor(email, baseURL!));
    await page.waitForURL('**/today');
    await expect(app.ring).toBeVisible();

    // The same account, upgraded in place: same id, same ninety days, no expiry, no banner.
    const member = await page.evaluate(() => fetch('/api/v1/me').then((response) => response.json()));
    expect(member).toMatchObject({ id: guest.id, kind: 'member', email, expiresAt: null });
    expect(await app.xp()).toBe(xp);
    await expect(page.getByText('Demo account. It is erased in 24 hours.')).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: 'Done: Track spending' })).toBeVisible();
    const sheet = await app.openProfile();
    await expect(sheet.getByText(`Signed in as ${email}`)).toBeVisible();
  });

  test('a link without a token, or with a made-up one, is explained', async ({ page }) => {
    await page.goto('/auth/link');
    await expect(page.getByText('This link is incomplete')).toBeVisible();
    await page.goto('/auth/link#token=made-up-token');
    await page.reload();
    await expect(page.getByText('This link has expired')).toBeVisible();
  });

  test('sign out ends the session and forgets what this browser cached @desktop', async ({ page, app }) => {
    await app.startDemo();
    const profile = await app.openProfile();
    await profile.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('button', { name: 'Try the demo' })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/');

    expect(await page.evaluate(() => fetch('/api/v1/me').then((response) => response.status))).toBe(401);
    expect(await page.evaluate(() => caches.has('ascend-api'))).toBe(false);
    // The shell is for someone signed in: its routes send a visitor back to the landing page.
    await page.goto('/today');
    await expect(page.getByRole('button', { name: 'Try the demo' })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/');
  });

  test('delete account asks first, then removes the account for good', async ({ page, app, context }) => {
    await app.startDemo();
    const cookie = (await context.cookies()).find((candidate) => candidate.name === 'ascend_sid')!;
    const profile = await app.openProfile();

    await profile.getByRole('button', { name: 'Delete account' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Delete this account?' });
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirm).toBeHidden();
    expect(await page.evaluate(() => fetch('/api/v1/me').then((response) => response.status))).toBe(200);

    await profile.getByRole('button', { name: 'Delete account' }).click();
    await confirm.getByRole('button', { name: 'Delete everything' }).click();
    await expect(page.getByRole('button', { name: 'Try the demo' })).toBeVisible();
    await expect(page.getByText('Account deleted.')).toBeVisible();

    // The old cookie opens nothing: the session went with the account.
    await context.addCookies([cookie]);
    expect(await page.evaluate(() => fetch('/api/v1/me').then((response) => response.status))).toBe(401);
  });
});
