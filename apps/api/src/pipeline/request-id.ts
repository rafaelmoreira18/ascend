import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { randomUUID } from 'node:crypto';

export const REQUEST_ID_HEADER = 'X-Request-Id';

/** Ids set in front of the API, most specific first: API Gateway's (mapped by the stage), CloudFront's. */
const INBOUND_HEADERS = ['x-request-id', 'x-amz-cf-id'];

/** Short and free of spaces and control characters, so an id can never forge a second log line. */
const SAFE_ID = /^[\w.:=+/-]{8,128}$/;

/**
 * Gives every request an id, answers with it as `X-Request-Id` and makes it available to the log lines
 * of the request (`requestIdOf`). The id of the edge is reused when there is one, so a line of the API
 * log can be matched with the access log of API Gateway and with what a user reports.
 */
export function requestId(): RequestHandler {
  return (request: Request, response: Response, next: NextFunction): void => {
    const inbound = INBOUND_HEADERS.map((name) => request.headers[name]).find(
      (value): value is string => typeof value === 'string' && SAFE_ID.test(value),
    );
    response.setHeader(REQUEST_ID_HEADER, inbound ?? randomUUID());
    next();
  };
}

export function requestIdOf(response: Response): string {
  const id = response.getHeader(REQUEST_ID_HEADER);
  return typeof id === 'string' ? id : 'unknown';
}
