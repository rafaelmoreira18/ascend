/**
 * Audio for the demo episodes. No audio file is shipped and no publisher is contacted: an episode's URL
 * is a stable address under the mock API, and when the player loads it the address is swapped for a
 * silent WAV of the episode's length, built on the spot. The address (not a `blob:` URL) is what the
 * app sees and stores, so an episode restored after a reload still plays.
 */
const AUDIO_PATH = '/api/v1/mock/audio/';
/** The lowest rate every browser decodes; 8-bit mono keeps half an hour around 14 MB. */
const SAMPLE_RATE = 8_000;
const HEADER_BYTES = 44;
/** The level of silence in unsigned 8-bit PCM. */
const SILENCE = 128;

export const audioUrl = (episodeId: string, seconds: number): string =>
  `${AUDIO_PATH}${encodeURIComponent(episodeId)}.wav?seconds=${Math.round(seconds)}`;

function silentWav(seconds: number): Blob {
  const samples = Math.max(1, Math.round(seconds)) * SAMPLE_RATE;
  const header = new DataView(new ArrayBuffer(HEADER_BYTES));
  const ascii = (offset: number, tag: string) =>
    [...tag].forEach((char, index) => header.setUint8(offset + index, char.charCodeAt(0)));
  ascii(0, 'RIFF');
  header.setUint32(4, HEADER_BYTES - 8 + samples, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  header.setUint32(16, 16, true);
  // PCM, one channel, one byte per sample: the byte rate equals the sample rate.
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, SAMPLE_RATE, true);
  header.setUint32(28, SAMPLE_RATE, true);
  header.setUint16(32, 1, true);
  header.setUint16(34, 8, true);
  ascii(36, 'data');
  header.setUint32(40, samples, true);
  return new Blob([header, new Uint8Array(samples).fill(SILENCE)], { type: 'audio/wav' });
}

/** One episode plays at a time, so one buffer is kept: loading another frees the previous one. */
let loaded: { address: string; url: string } | null = null;

function playable(source: string): string {
  let address: URL;
  try {
    address = new URL(source, location.origin);
  } catch {
    return source;
  }
  if (address.origin !== location.origin || !address.pathname.startsWith(AUDIO_PATH)) return source;
  if (loaded?.address === address.href) return loaded.url;
  if (loaded) URL.revokeObjectURL(loaded.url);
  const seconds = Number(address.searchParams.get('seconds')) || 60;
  loaded = { address: address.href, url: URL.createObjectURL(silentWav(seconds)) };
  return loaded.url;
}

/**
 * Makes media elements understand the mock's audio addresses. An `<audio>` does not load through
 * `fetch`, so the fetch wrapper cannot answer for it; without a service worker, the `src` setter is the
 * only door. Everything that is not a mock address goes through untouched.
 */
export function installMockAudio(): void {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
  const assign = descriptor?.set;
  if (!descriptor || !assign) return;
  Object.defineProperty(HTMLMediaElement.prototype, 'src', {
    ...descriptor,
    set(this: HTMLMediaElement, value: string) {
      assign.call(this, playable(String(value)));
    },
  });
}
