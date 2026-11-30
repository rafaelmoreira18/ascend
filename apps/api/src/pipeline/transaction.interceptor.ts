import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { Observable } from 'rxjs';
import { from, lastValueFrom } from 'rxjs';
import { Db } from '../database/db.service';

/**
 * One transaction per request, on the runtime role, with `app.user_id` set to the signed-in user (or to
 * nobody on a public route). Everything the handler does through `Db` joins it: a request either
 * happens completely or not at all, and row level security sees the right user in every statement.
 */
@Injectable()
export class TransactionInterceptor implements NestInterceptor {
  constructor(private readonly db: Db) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    const userId = request.auth?.userId ?? null;
    // Subscribing inside the transaction's async context is what makes the handler see it.
    return from(this.db.transaction(userId, () => lastValueFrom(next.handle(), { defaultValue: undefined })));
  }
}
