import type { ExecutionContext } from '@nestjs/common';
import { SetMetadata, createParamDecorator } from '@nestjs/common';
import type { Locale } from '@ascend/domain';
import type { Request } from 'express';
import { unauthenticated } from './app-error';

/** Who is making the request, resolved from the session cookie by the session guard. */
export interface AuthContext {
  userId: string;
  sessionId: string;
  kind: 'guest' | 'member';
  timezone: string;
  locale: Locale;
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}

export const SESSION_COOKIE = 'ascend_sid';

export const IS_PUBLIC = 'ascend:public';

/** Marks a route that works without a session. It runs without a user and may only touch unscoped tables. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** The signed-in user. On a public route use `OptionalUser`, which may be undefined. */
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): AuthContext => {
  const auth = context.switchToHttp().getRequest<Request>().auth;
  if (!auth) throw unauthenticated();
  return auth;
});

export const OptionalUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthContext | undefined =>
    context.switchToHttp().getRequest<Request>().auth,
);
