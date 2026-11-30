import { Logger, ServiceUnavailableException } from '@nestjs/common';
import request from 'supertest';
import { buildOpenApi } from '../src/app.setup';
import { AppError } from '../src/common/app-error';
import { Db } from '../src/database/db.service';
import { XpService } from '../src/modules/xp/xp.service';
import type { TestApp } from './support/app';
import { API, browser, createTestApp, signUp, startDemo, today } from './support/app';

describe('request pipeline', () => {
  let test: TestApp;

  beforeAll(async () => {
    test = await createTestApp();
  });

  afterAll(async () => {
    await test.close();
  });

  describe('errors', () => {
    it('answers an unknown route with a problem', async () => {
      const response = await browser(test.app).get(`${API}/nowhere`).expect(404);
      expect(response.headers['content-type']).toMatch(/application\/problem\+json/);
      expect(response.body).toMatchObject({
        type: 'urn:ascend:problem:not_found',
        title: 'Not Found',
        status: 404,
        code: 'not_found',
      });
    });

    it('answers malformed JSON with a problem', async () => {
      const response = await request(test.app.getHttpServer())
        .post(`${API}/auth/demo`)
        .set('X-Requested-With', 'ascend')
        .set('Content-Type', 'application/json')
        .send('{"timezone": ')
        .expect(400);
      expect(response.headers['content-type']).toMatch(/application\/problem\+json/);
      expect(response.body).toMatchObject({ status: 400, code: 'bad_request' });
    });

    it('logs an unexpected failure and does not leak it', async () => {
      const { agent } = await startDemo(test);
      const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      const failure = jest
        .spyOn(test.app.get(Db), 'one')
        .mockRejectedValueOnce(new Error('connection reset by peer at 10.0.0.12'));
      const response = await agent.get(`${API}/me`).expect(500);
      failure.mockRestore();
      expect(response.body).toEqual({
        type: 'urn:ascend:problem:internal',
        title: 'Internal Server Error',
        status: 500,
        code: 'internal',
      });
      expect(logged).toHaveBeenCalledTimes(1);
      const line = logged.mock.calls[0]![0] as string;
      expect(line).toContain('connection reset by peer');
      // The line can be matched with the answer the client got, and with the edge's access log.
      const id = response.headers['x-request-id'] as string;
      expect(id).toMatch(/^[0-9a-f-]{36}$/);
      expect(line).toContain(`GET ${API}/me -> 500 internal [request ${id}]`);
      logged.mockRestore();
    });

    describe('what a failure writes to the log', () => {
      let error: jest.SpyInstance;
      let warn: jest.SpyInstance;
      let debug: jest.SpyInstance;

      beforeEach(() => {
        error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
        warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        debug = jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
      });

      afterEach(() => jest.restoreAllMocks());

      it('reports an upstream that did not answer as a warning, not as an error', async () => {
        const { agent } = await startDemo(test);
        const cases = [
          new AppError(503, 'catalog_unavailable', 'The podcast directory did not answer'),
          new AppError(502, 'feed_unavailable', 'The feed of this show could not be read'),
          new AppError(503, 'mail_unavailable', 'The sign-in e-mail could not be sent, try again'),
        ];
        for (const failure of cases) {
          jest.spyOn(test.app.get(Db), 'one').mockRejectedValueOnce(failure);
          const response = await agent.get(`${API}/me?probe=secret-in-query`).expect(failure.status);
          expect(response.body).toMatchObject({ code: failure.code, detail: failure.message });
          expect(warn).toHaveBeenLastCalledWith(
            `GET ${API}/me -> ${failure.status} ${failure.code} [request ${response.headers['x-request-id']}]`,
          );
        }
        expect(warn).toHaveBeenCalledTimes(3);
        expect(error).not.toHaveBeenCalled();
      });

      it('keeps the mistakes of a client out of the error log, and its secrets out of every log', async () => {
        const agent = browser(test.app);
        await agent
          .get(`${API}/me?token=secret-in-query`)
          .set('Cookie', 'ascend_sid=secret-cookie')
          .expect(401);
        await agent.get(`${API}/nowhere`).expect(404);
        await agent.post(`${API}/auth/magic-link`).send({ email: 'secret-in-body' }).expect(422);
        expect(error).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();
        const lines = debug.mock.calls.map((call) => String(call[0]));
        expect(lines).toEqual([
          expect.stringMatching(
            new RegExp(`^GET ${API}/me -> 401 unauthenticated \\[request [0-9a-f-]{36}\\]$`),
          ),
          expect.stringMatching(new RegExp(`^GET ${API}/nowhere -> 404 not_found \\[request `)),
          expect.stringMatching(
            new RegExp(`^POST ${API}/auth/magic-link -> 422 validation_failed \\[request `),
          ),
        ]);
        expect(lines.join('\n')).not.toMatch(/secret/);
      });

      it('still reports a 5xx nobody planned for as an error', async () => {
        const { agent } = await startDemo(test);
        jest
          .spyOn(test.app.get(Db), 'one')
          .mockRejectedValueOnce(new ServiceUnavailableException('pool exhausted'));
        const response = await agent.get(`${API}/me`).expect(503);
        expect(response.body).toEqual({
          type: 'urn:ascend:problem:internal',
          title: 'Service Unavailable',
          status: 503,
          code: 'internal',
        });
        expect(error).toHaveBeenCalledTimes(1);
        expect(warn).not.toHaveBeenCalled();
      });

      it('reuses the id the edge gave the request, and ignores one that could forge a log line', async () => {
        const agent = browser(test.app);
        const edge = await agent
          .get(`${API}/health`)
          .set('X-Amz-Cf-Id', 'Uk9zYWxpbmQgRnJhbmtsaW4=_edge-01')
          .expect(200);
        expect(edge.headers['x-request-id']).toBe('Uk9zYWxpbmQgRnJhbmtsaW4=_edge-01');
        const gateway = await agent
          .get(`${API}/health`)
          .set('X-Request-Id', 'JKJaXmPLvHcESHA=')
          .set('X-Amz-Cf-Id', 'Uk9zYWxpbmQgRnJhbmtsaW4=_edge-01')
          .expect(200);
        expect(gateway.headers['x-request-id']).toBe('JKJaXmPLvHcESHA=');
        const forged = await agent
          .get(`${API}/health`)
          .set('X-Request-Id', 'a b] ERROR fake line')
          .expect(200);
        expect(forged.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
      });
    });

    it('sets security headers and hides the framework', async () => {
      const response = await browser(test.app).get(`${API}/health`).expect(200);
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-powered-by']).toBeUndefined();
    });
  });

  describe('transaction per request', () => {
    it('rolls back everything when a request fails half way', async () => {
      const { agent } = await signUp(test);
      const habit = (
        await agent
          .post(`${API}/habits`)
          .send({ name: 'All or nothing', icon: 'star', kind: 'build' })
          .expect(201)
      ).body as { id: string };
      const before = (await agent.get(`${API}/today`).expect(200)).body as { progress: { xp: number } };

      // The log and its XP are already written when the last step of the request blows up.
      const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      const failure = jest
        .spyOn(test.app.get(XpService), 'progress')
        .mockRejectedValueOnce(new Error('boom'));
      await agent.put(`${API}/habits/${habit.id}/logs/${today()}`).send({ status: 'done' }).expect(500);
      failure.mockRestore();
      logged.mockRestore();

      const after = (await agent.get(`${API}/today`).expect(200)).body as {
        progress: { xp: number };
        habits: Array<{ id: string; today: { status: string; xpAwarded: number } }>;
      };
      expect(after.progress.xp).toBe(before.progress.xp);
      expect(after.habits.find((candidate) => candidate.id === habit.id)!.today).toMatchObject({
        status: 'pending',
        xpAwarded: 0,
      });
    });

    it('refuses queries outside a transaction instead of running them unscoped', async () => {
      const db = test.app.get(Db);
      await expect(db.query('SELECT 1')).rejects.toThrow(/No transaction/);
      const rows = await db.unscoped<{ count: number }>('SELECT count(*)::int AS count FROM habits');
      expect(rows[0]!.count).toBe(0);
    });

    it('runs public routes without a user', async () => {
      const db = test.app.get(Db);
      const seen = await db.transaction(null, () =>
        db.one<{ id: string | null }>('SELECT app.current_user_id() AS id'),
      );
      expect(seen).toEqual({ id: null });
    });
  });

  describe('origin verification', () => {
    let behindCdn: TestApp;

    beforeAll(async () => {
      behindCdn = await createTestApp({ ORIGIN_VERIFY_SECRET: 'shared-with-the-cdn' });
    });

    afterAll(async () => {
      await behindCdn.close();
      delete process.env.ORIGIN_VERIFY_SECRET;
    });

    it('refuses requests that did not come through the CDN', async () => {
      const direct = await browser(behindCdn.app).get(`${API}/me`).expect(403);
      expect(direct.body).toMatchObject({ code: 'forbidden' });
      await browser(behindCdn.app).get(`${API}/me`).set('X-Origin-Verify', 'a-guess').expect(403);
      await browser(behindCdn.app)
        .post(`${API}/auth/demo`)
        .send({ timezone: 'UTC', locale: 'en' })
        .expect(403);
    });

    it('lets signed requests through to the rest of the pipeline', async () => {
      await browser(behindCdn.app).get(`${API}/me`).set('X-Origin-Verify', 'shared-with-the-cdn').expect(401);
      await browser(behindCdn.app)
        .post(`${API}/auth/demo`)
        .set('X-Origin-Verify', 'shared-with-the-cdn')
        .send({ timezone: 'UTC', locale: 'en' })
        .expect(201);
    });

    it('still answers the health check of the container itself', async () => {
      await browser(behindCdn.app).get(`${API}/health`).expect(200);
    });
  });

  describe('OpenAPI', () => {
    it('documents the routes of the first slice under /api/v1 with named schemas', () => {
      const document = buildOpenApi(test.app);
      const paths = Object.keys(document.paths);
      // Later slices add routes; this pins the first slice and the prefix, not the whole list.
      expect(paths.every((path) => path.startsWith('/api/v1/'))).toBe(true);
      expect(paths).toEqual(
        expect.arrayContaining([
          '/api/v1/auth/demo',
          '/api/v1/auth/logout',
          '/api/v1/auth/magic-link',
          '/api/v1/auth/magic-link/consume',
          '/api/v1/habit-templates',
          '/api/v1/habits',
          '/api/v1/habits/{id}',
          '/api/v1/habits/{id}/archive',
          '/api/v1/habits/{id}/logs/{day}',
          '/api/v1/habits/{id}/restore',
          '/api/v1/health',
          '/api/v1/me',
          '/api/v1/today',
        ]),
      );
      expect(Object.keys(document.components?.schemas ?? {})).toEqual(
        expect.arrayContaining([
          'Me',
          'Progress',
          'Habit',
          'HabitInput',
          'HabitPatch',
          'HabitDay',
          'HabitTemplate',
          'Today',
          'Problem',
        ]),
      );
      const operationIds = Object.values(document.paths).flatMap((path) =>
        Object.values(path as Record<string, { operationId?: string }>).map(
          (operation) => operation.operationId,
        ),
      );
      expect(new Set(operationIds).size).toBe(operationIds.length);
      expect(operationIds).toEqual(expect.arrayContaining(['createDemo', 'getToday', 'putHabitLog']));
    });
  });
});
