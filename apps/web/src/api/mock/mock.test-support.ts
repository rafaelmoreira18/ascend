import { expect } from 'vitest';
import type { Me } from '../types';
import type { MockRequest, MockResponse } from './http';
import { handle } from './server';

/** What the tests of the mock share: requests sent the way the fetch wrapper sends them, and a fresh demo. */

/** Sends a request the way the fetch wrapper does: the path may carry a query string. */
export function call(
  method: string,
  url: string,
  body?: unknown,
  extra: Partial<MockRequest> = {},
): MockResponse {
  const [path = '', search = ''] = url.split('?');
  return handle({ method, path, query: new URLSearchParams(search), body, idempotencyKey: null, ...extra });
}

export function get<T>(url: string): T {
  const response = call('GET', url);
  expect(response.status, `GET ${url}`).toBe(200);
  return response.body as T;
}

export function send<T>(method: string, url: string, body?: unknown, status = 200): T {
  const response = call(method, url, body);
  expect(response.status, `${method} ${url}`).toBe(status);
  return response.body as T;
}

export const xp = (): number => get<Me>('/me').progress.xp;

export function startDemo(locale: 'en' | 'pt-BR' = 'en'): void {
  localStorage.clear();
  expect(call('POST', '/auth/demo', { locale, timezone: 'UTC' }).status).toBe(201);
}
