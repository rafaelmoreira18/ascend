import { installMockAudio } from './audio';
import { handle } from './server';
import { describeUpload } from './vision';

const PREFIX = '/api/v1';

/**
 * Replaces `fetch` for `/api/v1/*` with the in-memory API (`vite --mode mock`). Everything else goes to
 * the network untouched. A little latency is added so skeletons, spinners and optimistic updates behave as
 * they will against a real server, and a browser that is offline fails the way a real request would.
 *
 * Two things do not travel as JSON and are prepared here for the (synchronous) handlers: a file body
 * (the upload of an image, measured first) and the audio of an episode (see audio.ts).
 */
export function installMockApi(): void {
  const network = window.fetch.bind(window);
  installMockAudio();

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(
      typeof input === 'string' || input instanceof URL ? input : input.url,
      location.origin,
    );
    if (url.origin !== location.origin || !url.pathname.startsWith(PREFIX)) return network(input, init);

    await new Promise((resolve) => setTimeout(resolve, 120 + Math.random() * 180));
    if (!navigator.onLine) throw new TypeError('Failed to fetch');

    const headers = new Headers(init?.headers);
    const sent = init?.body;
    const { status, body } = handle({
      method: (init?.method ?? 'GET').toUpperCase(),
      path: url.pathname.slice(PREFIX.length),
      query: url.searchParams,
      body: typeof sent === 'string' && sent ? JSON.parse(sent) : undefined,
      idempotencyKey: headers.get('Idempotency-Key'),
      upload: sent instanceof Blob ? await describeUpload(sent) : undefined,
    });
    return new Response(status === 204 ? null : JSON.stringify(body ?? {}), {
      status,
      headers: { 'Content-Type': status >= 400 ? 'application/problem+json' : 'application/json' },
    });
  };
}
