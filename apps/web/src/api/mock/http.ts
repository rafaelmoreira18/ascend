import type { MockState } from './state';

export interface MockResponse {
  status: number;
  body?: unknown;
}

/** A file body, already measured by the fetch wrapper: the handlers stay synchronous. */
export interface MockUpload {
  /** Where the bytes can be read from for as long as the page lives (an object URL). */
  url: string;
  contentType: string;
  sizeBytes: number;
  width: number;
  height: number;
}

export interface MockRequest {
  method: string;
  /** Path after `/api/v1`. */
  path: string;
  query: URLSearchParams;
  body: unknown;
  idempotencyKey: string | null;
  upload?: MockUpload;
}

/** What a feature module needs to answer a request of a signed-in user. */
export interface Ctx {
  state: MockState;
  method: string;
  path: string;
  query: URLSearchParams;
  input: Record<string, unknown>;
  upload: MockUpload | undefined;
  /** Today in the user's time zone. */
  today: string;
  /** Matches the verb and the path at once: `is('GET', /^\/goals$/)`. */
  is(verb: string, pattern: RegExp): RegExpExecArray | null;
}

/** A feature module's router: `null` means "not one of mine". */
export type Route = (ctx: Ctx) => MockResponse | null;

export const ok = (body: unknown, status = 200): MockResponse => ({ status, body });
export const noContent = (): MockResponse => ({ status: 204 });

export const problem = (status: number, code: string, fields?: Record<string, string[]>): MockResponse => ({
  status,
  body: { type: `urn:ascend:problem:${code}`, title: code, status, code, ...(fields ? { fields } : {}) },
});

export const notFound = (): MockResponse => problem(404, 'not_found');
export const invalid = (fields: Record<string, string[]>): MockResponse =>
  problem(422, 'validation_failed', fields);

export const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
