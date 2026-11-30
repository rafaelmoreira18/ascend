import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { Catch, HttpException, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { STATUS_CODES } from 'node:http';
import { QueryFailedError } from 'typeorm';
import type { FieldErrors } from '../common/app-error';
import { AppError } from '../common/app-error';
import { requestIdOf } from './request-id';

interface Problem {
  status: number;
  code: string;
  detail?: string;
  fields?: FieldErrors;
  /**
   * A 5xx the code raised on purpose with its own code (`catalog_unavailable`, `feed_unavailable`,
   * `mail_unavailable`): something outside the API did not answer. Not a bug, so not an error in the log.
   */
  expected?: boolean;
}

const CODE_BY_STATUS: Record<number, string> = {
  400: 'bad_request',
  401: 'unauthenticated',
  403: 'forbidden',
  404: 'not_found',
  409: 'conflict',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  422: 'validation_failed',
  429: 'rate_limited',
};

/** PostgreSQL errors a client can cause on purpose or by racing itself; anything else is a bug (500). */
const PROBLEM_BY_SQLSTATE: Record<string, Problem> = {
  '23505': { status: 409, code: 'conflict', detail: 'The resource already exists' },
  '23503': { status: 422, code: 'validation_failed', detail: 'A referenced resource does not exist' },
  '40001': { status: 409, code: 'conflict', detail: 'Concurrent update, try again' },
  '40P01': { status: 409, code: 'conflict', detail: 'Concurrent update, try again' },
};

/** Turns every error into `application/problem+json` with a stable `code`. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger('Problem');

  catch(error: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const problem = this.toProblem(error);
    this.log(problem, error, http.getRequest<Request>(), response);
    if (response.headersSent) return;
    response
      .status(problem.status)
      .type('application/problem+json')
      .send(
        JSON.stringify({
          type: `urn:ascend:problem:${problem.code}`,
          title: STATUS_CODES[problem.status] ?? 'Error',
          status: problem.status,
          code: problem.code,
          detail: problem.detail,
          fields: problem.fields,
        }),
      );
  }

  /**
   * One line per failed request, at the level of who has to act on it:
   * - `error`, with the stack: an unexpected failure, a bug or a dependency of ours that is down;
   * - `warn`: an upstream the code knows may fail (the module that called it logs the cause);
   * - `debug`: 4xx, the client's doing. Off in production (`main.ts`), where the access log has them.
   *
   * The line names the method, the path without its query string, the outcome and the request id.
   * Never headers, cookies, the body or the query: that is where tokens and personal data travel.
   */
  private log(problem: Problem, error: unknown, request: Request, response: Response): void {
    const line = `${request.method} ${pathOf(request)} -> ${problem.status} ${problem.code} [request ${requestIdOf(response)}]`;
    if (problem.status < 500) this.logger.debug(line);
    else if (problem.expected) this.logger.warn(line);
    // The stack goes to the log; the client only learns that it was our fault.
    else
      this.logger.error(
        `${line}\n${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
      );
  }

  private toProblem(error: unknown): Problem {
    if (error instanceof AppError) {
      return {
        status: error.status,
        code: error.code,
        detail: error.detail,
        fields: error.fields,
        expected: error.status >= 500 && error.code !== 'internal',
      };
    }
    if (error instanceof HttpException) {
      const status = error.getStatus();
      return { status, code: codeFor(status), detail: status < 500 ? error.message : undefined };
    }
    if (error instanceof QueryFailedError) {
      const sqlState = (error.driverError as { code?: string } | undefined)?.code;
      const known = sqlState ? PROBLEM_BY_SQLSTATE[sqlState] : undefined;
      if (known) return known;
    }
    // Errors raised by Express middleware (body parser) carry their own 4xx status.
    const status = (error as { status?: unknown } | null)?.status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return { status, code: codeFor(status), detail: 'The request could not be read' };
    }
    return { status: 500, code: 'internal' };
  }
}

/** The path as the client wrote it, without the query string (search terms, cursors). */
function pathOf(request: Request): string {
  return (request.originalUrl ?? request.url ?? '').split('?')[0]!.slice(0, 200);
}

function codeFor(status: number): string {
  return CODE_BY_STATUS[status] ?? (status >= 500 ? 'internal' : 'bad_request');
}
