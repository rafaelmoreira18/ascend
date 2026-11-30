import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { forbidden, unauthenticated } from '../common/app-error';
import { IS_PUBLIC, SESSION_COOKIE } from '../common/auth-context';
import { SessionService } from '../modules/auth/session.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Resolves the `ascend_sid` cookie into the user of the request. Routes need a session unless they are
 * marked `@Public()`; a public route still learns who is calling when a valid cookie comes along.
 *
 * Mutations must also carry `X-Requested-With: ascend`. A cross-site form or image cannot add a custom
 * header, so together with SameSite=Lax this closes CSRF without a token.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    if (!SAFE_METHODS.has(request.method) && request.get('x-requested-with') !== 'ascend') {
      throw forbidden('Mutations require the X-Requested-With: ascend header');
    }

    const token: unknown = (request.cookies as Record<string, unknown> | undefined)?.[SESSION_COOKIE];
    const session = typeof token === 'string' && token ? await this.sessions.resolve(token) : null;
    const auth = session?.auth ?? null;
    if (auth) request.auth = auth;
    if (session?.renewedUntil) {
      // The session was just extended: the browser must keep the cookie as long as the server does.
      this.sessions.setCookie(context.switchToHttp().getResponse<Response>(), {
        token: token as string,
        expiresAt: session.renewedUntil,
      });
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!auth && !isPublic) throw unauthenticated();
    return true;
  }
}
