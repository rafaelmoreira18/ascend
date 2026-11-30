import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from './support/fixtures';

const here = path.dirname(fileURLToPath(import.meta.url));
/** A real PNG that is already in the repository: the 512 px app icon. */
const PICTURE = path.join(here, '../public/icons/icon-512.png');

test.describe('Morning session and vision board', () => {
  test('the guided session saves gratitudes and outcomes, awards its XP once and marks its habit', async ({
    page,
    app,
  }) => {
    test.slow();
    await app.startDemo();
    const before = { ring: await app.ringCount(), xp: await app.xp() };
    await expect(page.getByRole('checkbox', { name: 'Done: Morning session' })).not.toBeChecked();

    // Full screen, no chrome: the tab bar and the quick log are gone.
    await page.getByRole('link', { name: /Morning session/ }).click();
    await page.waitForURL('**/morning');
    await expect(page.getByRole('heading', { name: 'Start the day on purpose' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Sections' })).toHaveCount(0);
    await app.expectAccessible('morning: intro');
    await page.getByRole('button', { name: 'Begin' }).click();

    // Breathing: 4-4-4-4 with the phase announced; it can be skipped.
    await expect(page.getByText('Breathe in')).toBeVisible();
    await expect(page.getByText(/^Cycle 1 of \d+$/)).toBeVisible();
    await app.expectAccessible('morning: breathing');
    await page.getByRole('button', { name: 'Skip the breathing' }).click();

    // Three gratitudes, one at a time.
    await page.getByLabel('Gratitude 1').fill('A quiet morning');
    await app.expectAccessible('morning: gratitude');
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByLabel('Gratitude 2').fill('My sister');
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByLabel('Gratitude 3').fill('Coffee on the balcony');
    await page.getByRole('button', { name: 'Continue' }).click();

    // Visualization over the vision board (the demo has one), with today's three outcomes.
    await expect(page.getByRole('heading', { name: 'See today already done' })).toBeVisible();
    await expect(page.getByText('Add pictures to your vision board and they will play here.')).toHaveCount(0);
    await page.getByLabel('Outcome 1').fill('Ship the release');
    await page.getByLabel('Outcome 2').fill('Run 5 km');
    await page.getByLabel('Outcome 3').fill('Call my father');
    await app.expectAccessible('morning: visualization');
    await page.getByRole('button', { name: 'Finish the session' }).click();

    await expect(page.getByRole('heading', { name: 'Carry this into the day' })).toBeVisible();
    await expect(page.getByText('+20 XP')).toBeVisible();
    await expect(page.getByText('Ship the release')).toBeVisible();
    await app.dismissCelebration();
    await app.expectAccessible('morning: closing');
    await page.getByRole('button', { name: 'Back to Today' }).click();
    await page.waitForURL('**/today');
    await app.dismissCelebration();

    // Today: the card is gone, the habit is checked, the ring and the XP moved.
    await expect(page.getByRole('link', { name: /Morning session.*Begin/ })).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: 'Done: Morning session' })).toBeChecked();
    await expect(app.ring).toHaveAccessibleName(
      `${before.ring.done + 1} of ${before.ring.total} habits done today`,
    );
    expect(await app.xp()).toBe(before.xp + 20);

    // The server kept it, and a second run the same day does not pay again.
    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'Done: Morning session' })).toBeChecked();
    expect(await app.xp()).toBe(before.xp + 20);
    await page.goto('/morning');
    await expect(page.getByRole('heading', { name: 'Today’s session is done' })).toBeVisible();
    await expect(page.getByText('Ship the release')).toBeVisible();
    await page.getByRole('button', { name: 'Go through it again' }).click();
    await page.getByRole('button', { name: 'Skip the breathing' }).click();
    // What was written this morning is still in the fields.
    await expect(page.getByLabel('Gratitude 1')).toHaveValue('A quiet morning');
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Finish the session' }).click();
    await expect(page.getByText('Already counted today')).toBeVisible();
    await page.getByRole('button', { name: 'Back to Today' }).click();
    expect(await app.xp()).toBe(before.xp + 20);
  });

  test('leaving half way keeps what was written', async ({ page, app }) => {
    // The intro says "You can leave at any moment; what you wrote is kept": every pause sends the
    // unfinished session to the API, and the device keeps a draft of its own.
    await app.startDemo();
    await page.goto('/morning');
    await page.getByRole('button', { name: 'Begin' }).click();
    await page.getByRole('button', { name: 'Skip the breathing' }).click();
    await page.getByLabel('Gratitude 1').fill('Kept across visits');
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Leave the session' }).click();
    await page.waitForURL('**/today');
    // Not finished: no XP, the habit still open.
    await expect(page.getByRole('checkbox', { name: 'Done: Morning session' })).not.toBeChecked();

    // The intro promises "what you wrote is kept": the server has it...
    const day = await page.evaluate(() => new Intl.DateTimeFormat('en-CA').format(new Date()));
    await expect
      .poll(() =>
        page.evaluate(
          (today) => fetch(`/api/v1/morning-sessions/${today}`).then((response) => response.text()),
          day,
        ),
      )
      .toContain('Kept across visits');

    // ...and the next visit starts from it.
    await page.goto('/morning');
    await page.getByRole('button', { name: 'Begin' }).click();
    await page.getByRole('button', { name: 'Skip the breathing' }).click();
    await expect(page.getByLabel('Gratitude 1')).toHaveValue('Kept across visits');
  });

  test('the session works offline and syncs once when the connection returns', async ({
    page,
    app,
    context,
  }) => {
    await app.startDemo();
    await app.returnAsInstalled();
    const before = await app.xp();
    await page.getByRole('link', { name: /Morning session/ }).click();
    await page.getByRole('button', { name: 'Begin' }).click();
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Skip the breathing' }).click();
    await page.getByLabel('Gratitude 1').fill('Written with no signal');
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Skip' }).click();
    await page.getByRole('button', { name: 'Skip' }).click();
    await page.getByRole('button', { name: 'Finish the session' }).click();
    await expect(page.getByText('Saved on this device. It syncs when you are back online.')).toBeVisible();
    await page.getByRole('button', { name: 'Back to Today' }).click();
    await expect(page.getByRole('checkbox', { name: 'Done: Morning session' })).toBeChecked();

    await context.setOffline(false);
    await expect(page.getByRole('status').filter({ hasText: /waiting|Saving/ })).toHaveCount(0, {
      timeout: 20_000,
    });
    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'Done: Morning session' })).toBeChecked();
    expect(await app.xp()).toBe(before + 20);
    const day = await page.evaluate(() => new Intl.DateTimeFormat('en-CA').format(new Date()));
    const session = await page.evaluate(
      (today) => fetch(`/api/v1/morning-sessions/${today}`).then((response) => response.json()),
      day,
    );
    expect(JSON.stringify(session)).toContain('Written with no signal');
  });

  test('vision board: an uploaded image appears on the board, can be captioned and removed', async ({
    page,
    app,
  }) => {
    await app.startDemo();
    await page.goto('/vision');
    await expect(page.getByRole('heading', { name: 'Vision board', level: 1 })).toBeVisible();
    // The demo comes with a board; each tile is a button named by its caption.
    const tiles = page.getByRole('main').getByRole('listitem').getByRole('button');
    await expect(page.getByText('9 images')).toBeVisible();
    await expect(tiles).toHaveCount(9);
    await expect(tiles.filter({ hasText: 'Crossing the finish line of my first 10K' })).toBeVisible();
    await app.expectAccessible('vision board');

    await page.getByRole('button', { name: 'Add image' }).click();
    const sheet = page.getByRole('dialog', { name: 'Add to your vision board' });
    await expect(
      sheet.getByText('Images are resized on your device before they are sent and only you can see them.'),
    ).toBeVisible();
    await app.expectAccessible('vision: add sheet');
    await sheet.locator('input[type="file"]:not([capture])').setInputFiles(PICTURE);
    await sheet.getByLabel('Caption').fill('The summit, next winter');
    await app.expectAccessible('vision: preview and caption');
    await sheet.getByRole('button', { name: 'Add to board' }).click();
    await expect(page.getByText('Added to your vision board')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('10 images')).toBeVisible();
    const added = tiles.filter({ hasText: 'The summit, next winter' });
    await expect(added).toBeVisible();

    // It is really stored: after a reload the board has it and every picture loads for this session.
    await page.reload();
    await expect(tiles).toHaveCount(10);
    await expect
      .poll(() =>
        page.evaluate(() =>
          Array.from(document.querySelectorAll<HTMLImageElement>('main img')).every(
            (image) => image.complete && image.naturalWidth > 0,
          ),
        ),
      )
      .toBe(true);
    // The address of a picture is signed for a while; without the signature it opens nothing.
    const source = await added.getByRole('img').getAttribute('src');
    const unsigned = await page.evaluate(
      (url) => fetch(url.split('?')[0]!).then((response) => response.status),
      new URL(source!, page.url()).toString(),
    );
    expect([401, 403, 404]).toContain(unsigned);

    // Remove it: asked first, then gone for good.
    await added.click();
    const viewer = page.getByRole('dialog', { name: 'Image viewer' });
    await app.expectAccessible('vision: viewer');
    await viewer.getByRole('button', { name: 'Edit image' }).click();
    const edit = page.getByRole('dialog', { name: 'Edit image' });
    await edit.getByRole('button', { name: 'Remove from board' }).click();
    await expect(page.getByText('Remove this image?')).toBeVisible();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(page.getByText('Image removed')).toBeVisible();
    await expect(page.getByText('9 images')).toBeVisible();
    await expect(tiles.filter({ hasText: 'The summit, next winter' })).toHaveCount(0);
  });

  test.describe('a file that is not an image', () => {
    // Chrome reports the failed decode of a broken blob as a connect-src violation; the app never
    // fetches it. The page watch stays strict for everything else.
    test.use({ expectedPageProblems: [/Connecting to 'blob:/] });

    test('is refused on the device, with the reason, and nothing is uploaded', async ({ page, app }) => {
      await app.startDemo();
      await page.goto('/vision');
      const uploads: string[] = [];
      page.on('request', (request) => {
        if (request.method() !== 'GET' && /upload-slots|storage/.test(request.url()))
          uploads.push(request.url());
      });
      await page.getByRole('button', { name: 'Add image' }).click();
      const sheet = page.getByRole('dialog', { name: 'Add to your vision board' });
      await sheet.locator('input[type="file"]:not([capture])').setInputFiles({
        name: 'notes.png',
        mimeType: 'image/png',
        buffer: Buffer.from('this is not a picture'),
      });
      await sheet.getByRole('button', { name: 'Add to board' }).click();
      await expect(page.getByText('That file could not be opened as an image.')).toBeVisible();
      expect(uploads).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(page.getByText('9 images')).toBeVisible();
    });
  });
});
