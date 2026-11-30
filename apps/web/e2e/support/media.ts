import type { Page } from '@playwright/test';

// A 1x1 transparent PNG.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

/** A silent WAV (8 kHz, mono, 8 bit) of the given length: real audio a browser plays in real time. */
export function silence(seconds: number): Buffer {
  const samples = seconds * 8000;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + samples, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(8000, 24);
  header.writeUInt32LE(8000, 28);
  header.writeUInt16LE(1, 32);
  header.writeUInt16LE(8, 34);
  header.write('data', 36);
  header.writeUInt32LE(samples, 40);
  return Buffer.concat([header, Buffer.alloc(samples, 0x80)]);
}

/**
 * Podcast artwork and audio live on publishers' hosts. The suite must not depend on them, so every
 * request that leaves the app's origin is answered here: pictures with one pixel, audio with silence.
 * Returns the URLs that were asked for, so a test can tell that the player went to the publisher.
 */
export async function stubPublishers(
  page: Page,
  audioSeconds = 180,
): Promise<{ audio: string[]; images: string[] }> {
  const asked = { audio: [] as string[], images: [] as string[] };
  const wav = silence(audioSeconds);
  const own = new URL(process.env.E2E_BASE_URL ?? 'http://127.0.0.1').host;
  await page.route(
    (url) => url.host !== own && (url.protocol === 'http:' || url.protocol === 'https:'),
    async (route) => {
      const type = route.request().resourceType();
      if (type === 'media') {
        asked.audio.push(route.request().url());
        // Ranges are honoured, as publishers' hosts do: without them a browser cannot seek.
        const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers()['range'] ?? '');
        const start = range ? Number(range[1]) : 0;
        const end = range?.[2] ? Math.min(Number(range[2]), wav.length - 1) : wav.length - 1;
        await route.fulfill({
          status: range ? 206 : 200,
          contentType: 'audio/wav',
          headers: {
            'Accept-Ranges': 'bytes',
            ...(range ? { 'Content-Range': `bytes ${start}-${end}/${wav.length}` } : {}),
          },
          body: wav.subarray(start, end + 1),
        });
      } else if (type === 'image') {
        asked.images.push(route.request().url());
        await route.fulfill({ status: 200, contentType: 'image/png', body: PIXEL });
      } else {
        await route.abort('blockedbyclient');
      }
    },
  );
  return asked;
}
