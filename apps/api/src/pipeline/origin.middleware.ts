import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { STATUS_CODES } from 'node:http';
import type { AppConfig } from '../config/app-config';

const ORIGIN_VERIFY_HEADER = 'x-origin-verify';

/** The one route a process on the same host may call unsigned: the container health check. */
export const HEALTH_PATH = '/api/v1/health';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * When the API sits behind a CDN that signs its requests with a shared secret (`X-Origin-Verify`),
 * refuses everything that did not come through it. Without this, whoever finds the origin's own address
 * skips the edge and can forge `X-Forwarded-For`, which the rate limits trust.
 *
 * It is an Express middleware and not a Nest guard, because a guard only runs for a route some
 * controller handles: unknown paths, the Swagger pages and requests whose body cannot be parsed would be
 * answered without the check. Mounted before the body parser, it reads nothing of an unsigned request
 * beyond its headers. This is the only place the rule lives.
 *
 * Returns null when no secret is configured (local development): there is nothing to mount.
 */
export function originVerification(config: Pick<AppConfig, 'originVerifySecret'>): RequestHandler | null {
  if (!config.originVerifySecret) return null;
  const expected = digest(config.originVerifySecret);

  return (request: Request, response: Response, next: NextFunction): void => {
    const header = request.headers[ORIGIN_VERIFY_HEADER];
    // Comparing digests keeps the comparison constant-time whatever the length of what was sent.
    if (typeof header === 'string' && timingSafeEqual(digest(header), expected)) return next();
    if (isHealthCheckFromThisHost(request)) return next();

    response
      .status(403)
      .type('application/problem+json')
      .send(
        JSON.stringify({
          type: 'urn:ascend:problem:forbidden',
          title: STATUS_CODES[403],
          status: 403,
          code: 'forbidden',
          detail: 'Requests must come through the public origin',
        }),
      );
  };
}

/**
 * Judged by the socket, never by `request.ip`: with `trust proxy` on, `request.ip` is whatever
 * `X-Forwarded-For` says, and that header is exactly what an unsigned caller controls.
 */
function isHealthCheckFromThisHost(request: Request): boolean {
  if (request.method !== 'GET') return false;
  const path = request.path.replace(/\/+$/, '');
  return path === HEALTH_PATH && LOOPBACK.has(request.socket.remoteAddress ?? '');
}
