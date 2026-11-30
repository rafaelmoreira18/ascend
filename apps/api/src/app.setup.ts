import type { INestApplication } from '@nestjs/common';
import { VersioningType } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { OpenAPIObject } from '@nestjs/swagger';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { SESSION_COOKIE } from './common/auth-context';
import { AppConfig } from './config/app-config';
import { originVerification } from './pipeline/origin.middleware';
import { requestId } from './pipeline/request-id';
import { CONFIG_SETTING } from './pipeline/throttling';
import { createValidationPipe } from './pipeline/validation.pipe';

/**
 * Everything that shapes HTTP, in one place, so the server, the e2e suite and the OpenAPI export all
 * run the very same application: `/api` prefix, `/v1` version, cookies, validation, security headers.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(AppConfig);
  const express = app as NestExpressApplication;
  express.set(CONFIG_SETTING, config);
  // Rate limits are per IP: trust exactly as many proxies as stand in front of the API, no more.
  express.set('trust proxy', config.trustProxy);
  express.disable('x-powered-by');

  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.use(
    helmet({
      contentSecurityPolicy: {
        // Over plain HTTP (local development) this directive would send Swagger's own assets to https.
        directives: { upgradeInsecureRequests: config.cookieSecure ? [] : null },
      },
    }),
  );
  // First of ours, so every answer carries the id, a refusal of the next middleware included.
  app.use(requestId());
  // After helmet, so a refusal carries the security headers; before everything else, so nothing of a
  // request that skipped the CDN is parsed. It also covers what no guard sees: unknown paths and Swagger.
  const verifyOrigin = originVerification(config);
  if (verifyOrigin) app.use(verifyOrigin);
  // Answers are per user and carry the session cookie: no browser or proxy may keep them. A route that
  // serves something cacheable sets its own header and wins.
  app.use('/api/v1', (_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(cookieParser());
  app.useGlobalPipes(createValidationPipe());
  app.enableShutdownHooks();
}

export function buildOpenApi(app: INestApplication): OpenAPIObject {
  const options = new DocumentBuilder()
    .setTitle('Ascend API')
    .setDescription(
      'Goals, habits, Life Wheel and learning. Authenticated by the `ascend_sid` cookie. Mutations require ' +
        '`X-Requested-With: ascend` and accept `Idempotency-Key`. Errors are `application/problem+json` with a ' +
        'stable `code`.',
    )
    .setVersion('1')
    .addCookieAuth(SESSION_COOKIE, { type: 'apiKey', in: 'cookie', name: SESSION_COOKIE }, SESSION_COOKIE)
    .build();
  return SwaggerModule.createDocument(app, options, {
    operationIdFactory: (_controllerKey, methodKey) => methodKey,
  });
}

export function mountSwagger(app: INestApplication): void {
  SwaggerModule.setup('api/docs', app, () => buildOpenApi(app), { jsonDocumentUrl: 'api/docs/openapi.json' });
}
