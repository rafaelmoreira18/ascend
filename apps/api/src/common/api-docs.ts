import { applyDecorators } from '@nestjs/common';
import { ApiCookieAuth, ApiExtraModels, ApiHeader, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { STATUS_CODES } from 'node:http';
import { SESSION_COOKIE } from './auth-context';
import { ProblemDto } from './problem.dto';

/** Documents the error answers of a route; every one of them is a Problem. */
export function ApiProblems(...statuses: number[]) {
  return applyDecorators(
    ApiExtraModels(ProblemDto),
    ...statuses.map((status) =>
      ApiResponse({
        status,
        description: STATUS_CODES[status],
        content: { 'application/problem+json': { schema: { $ref: getSchemaPath(ProblemDto) } } },
      }),
    ),
  );
}

/** A route that needs the session cookie. */
export function ApiSession() {
  return applyDecorators(ApiCookieAuth(SESSION_COOKIE), ApiProblems(401));
}

/** A mutation: needs the CSRF header and may be replayed safely with an idempotency key. */
export function ApiMutation() {
  return applyDecorators(
    ApiHeader({
      name: 'X-Requested-With',
      required: true,
      description: 'Must be `ascend`',
      schema: { type: 'string', enum: ['ascend'] },
    }),
    ApiHeader({
      name: 'Idempotency-Key',
      required: false,
      description: 'Makes the mutation run once per user and key; a replay returns the stored answer',
    }),
    ApiProblems(403, 422),
  );
}
