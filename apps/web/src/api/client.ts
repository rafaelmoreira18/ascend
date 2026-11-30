import type { Problem } from './types';

export const API_BASE = '/api/v1';

/** A failed call. `code` is the stable identifier the dictionaries translate (`errors.<code>`). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string[]>;

  constructor(status: number, code: string, detail?: string, fields?: Record<string, string[]>) {
    super(detail ?? code);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }

  /** The request never reached the server (offline, DNS, timeout). Such a call may be retried as is. */
  get network(): boolean {
    return this.status === 0;
  }

  /** The server may answer differently later: worth keeping in the offline queue. */
  get transient(): boolean {
    return this.status === 0 || this.status === 408 || this.status === 429 || this.status >= 500;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  /** Makes a mutation safe to repeat: the API executes it once per key. */
  idempotencyKey?: string;
  signal?: AbortSignal;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = API_BASE + path;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  const search = params.toString();
  return search ? `${url}?${search}` : url;
}

/**
 * The one door to the API: JSON in and out, the session cookie, the CSRF header on mutations and
 * `application/problem+json` turned into an `ApiError`.
 */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (method !== 'GET') headers['X-Requested-With'] = 'ascend';
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      credentials: 'same-origin',
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
    throw new ApiError(0, 'network');
  }

  if (response.ok) {
    if (response.status === 204 || response.status === 202) {
      // 202 carries `{}`; nothing in it is ever read.
      return undefined as T;
    }
    return (await response.json()) as T;
  }

  let problem: Partial<Problem> = {};
  try {
    problem = (await response.json()) as Partial<Problem>;
  } catch {
    /* A proxy or a crash answered with something that is not a problem document. */
  }
  // A 502/504 from the dev proxy means the API is not there: the same as being offline.
  const code = problem.code ?? (response.status >= 500 ? 'internal' : 'unknown');
  throw new ApiError(response.status, code, problem.detail, problem.fields);
}
