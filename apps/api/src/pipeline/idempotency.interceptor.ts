import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { Injectable, RequestMethod } from '@nestjs/common';
import { HTTP_CODE_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import type { Request, Response } from 'express';
import { createHash } from 'node:crypto';
import type { Observable } from 'rxjs';
import { from, lastValueFrom } from 'rxjs';
import { AppError, validationFailed } from '../common/app-error';
import { Db } from '../database/db.service';

const HEADER = 'idempotency-key';
const MAX_KEY_LENGTH = 200;
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
/** Share of stored keys that also sweep the user's keys older than the retention. */
const PURGE_CHANCE = 0.02;

interface StoredAnswer {
  request_hash: Buffer;
  status_code: number;
  response: unknown;
}

/**
 * A mutation that carries `Idempotency-Key` runs once per (user, key). The first execution stores its
 * answer in the same transaction as its effects; a replay gets that answer back without running again.
 * The offline queue of the PWA depends on this: it resends until it hears an answer.
 *
 * The key is claimed with an INSERT before the handler runs. A concurrent request with the same key
 * blocks on that row until the first one commits, then finds the stored answer; if the first one rolls
 * back, the claim vanishes with it and the second executes normally.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private readonly db: Db) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const key = request.get(HEADER);
    // Without a user there is no owner for the key: public routes are not replayable.
    if (!key || !request.auth || SAFE_METHODS.has(request.method)) return next.handle();
    if (key.length > MAX_KEY_LENGTH) {
      throw validationFailed(
        { 'Idempotency-Key': ['maxLength'] },
        `Idempotency-Key is limited to ${MAX_KEY_LENGTH} characters`,
      );
    }
    return from(this.once(key, request, http.getResponse<Response>(), declaredStatus(context), next));
  }

  private async once(
    key: string,
    request: Request,
    response: Response,
    status: number,
    next: CallHandler,
  ): Promise<unknown> {
    const requestHash = createHash('sha256')
      .update(`${request.method} ${request.originalUrl}\n${JSON.stringify(request.body ?? null)}`)
      .digest();

    const claimed = await this.db.query(
      `INSERT INTO idempotency_keys (user_id, key, request_hash, status_code)
       VALUES (app.current_user_id(), $1, $2, 0)
       ON CONFLICT (user_id, key) DO NOTHING
       RETURNING key`,
      [key, requestHash],
    );

    if (claimed.length === 0) {
      const stored = await this.db.one<StoredAnswer>(
        'SELECT request_hash, status_code, response FROM idempotency_keys WHERE key = $1',
        [key],
      );
      if (!stored || !stored.request_hash.equals(requestHash)) {
        throw new AppError(
          422,
          'idempotency_key_reused',
          'This Idempotency-Key was used with a different request',
        );
      }
      response.status(stored.status_code);
      response.setHeader('Idempotency-Replayed', 'true');
      return stored.response ?? undefined;
    }

    const body: unknown = await lastValueFrom(next.handle(), { defaultValue: undefined });
    await this.db.execute(
      'UPDATE idempotency_keys SET status_code = $2, response = $3::jsonb WHERE key = $1',
      [key, status, body === undefined ? null : JSON.stringify(body)],
    );
    if (Math.random() < PURGE_CHANCE) {
      await this.db.execute(`DELETE FROM idempotency_keys WHERE created_at < now() - interval '30 days'`);
    }
    return body;
  }
}

/** The status Nest will answer with: the handler's `@HttpCode`, or 201 for POST and 200 otherwise. */
function declaredStatus(context: ExecutionContext): number {
  const handler = context.getHandler();
  const declared = Reflect.getMetadata(HTTP_CODE_METADATA, handler) as number | undefined;
  if (declared) return declared;
  return Reflect.getMetadata(METHOD_METADATA, handler) === RequestMethod.POST ? 201 : 200;
}
