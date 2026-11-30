import type { TestApp } from './support/app';
import { API, TIMEZONE, browser, createTestApp } from './support/app';

const SECRET = 'shared-with-the-cdn';
const DEMO = { timezone: TIMEZONE, locale: 'en' };

/** Settings a test adds to the environment must not reach the next application of this file. */
function forget(...names: string[]): void {
  for (const name of names) delete process.env[name];
}

describe('hardening', () => {
  describe('origin verification covers everything the server answers', () => {
    let behindCdn: TestApp;

    beforeAll(async () => {
      behindCdn = await createTestApp({ ORIGIN_VERIFY_SECRET: SECRET }, { swagger: true });
    });

    afterAll(async () => {
      await behindCdn.close();
      forget('ORIGIN_VERIFY_SECRET');
    });

    it('refuses a direct request as a problem document that still carries the security headers', async () => {
      const response = await browser(behindCdn.app).get(`${API}/me`).expect(403);
      expect(response.headers['content-type']).toMatch(/application\/problem\+json/);
      expect(response.body).toEqual({
        type: 'urn:ascend:problem:forbidden',
        title: 'Forbidden',
        status: 403,
        code: 'forbidden',
        detail: 'Requests must come through the public origin',
      });
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['set-cookie']).toBeUndefined();
    });

    it('refuses a header of another length, an empty one and a repeated one', async () => {
      for (const guess of ['', SECRET.slice(0, -1), `${SECRET}x`, `${SECRET}, ${SECRET}`]) {
        await browser(behindCdn.app).get(`${API}/me`).set('X-Origin-Verify', guess).expect(403);
      }
    });

    it('refuses paths no controller handles, so the origin cannot be probed around the CDN', async () => {
      await browser(behindCdn.app).get(`${API}/nowhere`).expect(403);
      await browser(behindCdn.app).get('/').expect(403);
      await browser(behindCdn.app).get(`${API}/nowhere`).set('X-Origin-Verify', SECRET).expect(404);
    });

    it('covers the Swagger pages and the OpenAPI document', async () => {
      for (const path of ['/api/docs', '/api/docs/', '/api/docs/openapi.json']) {
        await browser(behindCdn.app).get(path).expect(403);
      }
      const signed = await browser(behindCdn.app)
        .get('/api/docs/openapi.json')
        .set('X-Origin-Verify', SECRET)
        .expect(200);
      expect(signed.body).toMatchObject({ info: { title: 'Ascend API' } });
    });

    it('refuses before the body is read', async () => {
      const response = await browser(behindCdn.app)
        .post(`${API}/auth/demo`)
        .set('Content-Type', 'application/json')
        .send('{"timezone": ')
        .expect(403);
      expect(response.body).toMatchObject({ code: 'forbidden' });
    });

    it('excepts only the health check, only from the host itself, and only as a GET', async () => {
      // supertest connects over loopback, like the container health check does.
      await browser(behindCdn.app).get(`${API}/health`).expect(200);
      await browser(behindCdn.app).get(`${API}/health/`).expect(200);
      await browser(behindCdn.app).post(`${API}/health`).expect(403);
      await browser(behindCdn.app).get(`${API}/health/../me`).expect(403);
      await browser(behindCdn.app).get(`${API}/healthy`).expect(403);
    });

    it('does not take the word of X-Forwarded-For for where a request came from', async () => {
      // The exception is decided by the socket: a remote caller claiming to be loopback gains nothing,
      // and here the caller IS loopback, so claiming a remote address must not lose the exception either.
      await browser(behindCdn.app).get(`${API}/me`).set('X-Forwarded-For', '127.0.0.1').expect(403);
      await browser(behindCdn.app).get(`${API}/health`).set('X-Forwarded-For', '203.0.113.9').expect(200);
    });

    it('lets requests signed by the CDN through to the rest of the pipeline', async () => {
      await browser(behindCdn.app).get(`${API}/me`).set('X-Origin-Verify', SECRET).expect(401);
      await browser(behindCdn.app)
        .post(`${API}/auth/demo`)
        .set('X-Origin-Verify', SECRET)
        .send(DEMO)
        .expect(201);
    });
  });

  describe('client address behind proxies', () => {
    const CLOUDFRONT = '130.176.0.10';
    const demoFrom = (test: TestApp, forwardedFor: string) =>
      browser(test.app).post(`${API}/auth/demo`).set('X-Forwarded-For', forwardedFor).send(DEMO);

    afterEach(() => forget('TRUST_PROXY_HOPS', 'THROTTLE_DEMO_PER_HOUR'));

    it('counts rate limits per visitor when two proxies stand in front (CloudFront, API Gateway)', async () => {
      const test = await createTestApp({ TRUST_PROXY_HOPS: '2', THROTTLE_DEMO_PER_HOUR: '1' });
      try {
        await demoFrom(test, `203.0.113.7, ${CLOUDFRONT}`).expect(201);
        await demoFrom(test, `203.0.113.7, ${CLOUDFRONT}`).expect(429);
        // Another visitor behind the same edge location has a counter of their own.
        await demoFrom(test, `203.0.113.8, ${CLOUDFRONT}`).expect(201);
        // Whatever the visitor writes in the header lands to the left of the entry the edge appends.
        await demoFrom(test, `198.51.100.1, 203.0.113.7, ${CLOUDFRONT}`).expect(429);
        await demoFrom(test, `10.0.0.1, 198.51.100.2, 203.0.113.7, ${CLOUDFRONT}`).expect(429);
      } finally {
        await test.close();
      }
    });

    it('ignores X-Forwarded-For entirely when no proxy is declared', async () => {
      const test = await createTestApp({ TRUST_PROXY_HOPS: '0', THROTTLE_DEMO_PER_HOUR: '1' });
      try {
        await demoFrom(test, '203.0.113.7').expect(201);
        await demoFrom(test, '203.0.113.8').expect(429);
      } finally {
        await test.close();
      }
    });
  });

  describe('headers and cookies', () => {
    afterEach(() => forget('COOKIE_SECURE'));

    it('sends the security headers on every answer, errors included', async () => {
      const test = await createTestApp();
      try {
        const ok = await browser(test.app).get(`${API}/health`).expect(200);
        const denied = await browser(test.app).get(`${API}/me`).expect(401);
        const missing = await browser(test.app).get(`${API}/nowhere`).expect(404);
        for (const response of [ok, denied, missing]) {
          expect(response.headers).toMatchObject({
            'x-content-type-options': 'nosniff',
            'x-frame-options': 'SAMEORIGIN',
            'referrer-policy': 'no-referrer',
            'cross-origin-opener-policy': 'same-origin',
            'cross-origin-resource-policy': 'same-origin',
          });
          expect(response.headers['strict-transport-security']).toMatch(/max-age=\d{8}/);
          expect(response.headers['content-security-policy']).toContain("default-src 'self'");
          expect(response.headers['x-powered-by']).toBeUndefined();
        }
      } finally {
        await test.close();
      }
    });

    it('forbids caches from keeping what the API answers', async () => {
      const test = await createTestApp();
      try {
        const created = await browser(test.app).post(`${API}/auth/demo`).send(DEMO).expect(201);
        expect(created.headers['cache-control']).toBe('no-store');
        const denied = await browser(test.app).get(`${API}/me`).expect(401);
        expect(denied.headers['cache-control']).toBe('no-store');
      } finally {
        await test.close();
      }
    });

    it('marks the session cookie Secure whenever the API is not in development', async () => {
      const cookieOf = async (test: TestApp) => {
        const response = await browser(test.app).post(`${API}/auth/demo`).send(DEMO).expect(201);
        return (response.headers['set-cookie'] as unknown as string[]).find((cookie) =>
          cookie.startsWith('ascend_sid='),
        )!;
      };

      const local = await createTestApp();
      try {
        const cookie = await cookieOf(local);
        expect(cookie).toMatch(/; HttpOnly/);
        expect(cookie).toMatch(/; SameSite=Lax/);
        expect(cookie).toMatch(/; Path=\//);
        expect(cookie).not.toMatch(/; Secure/);
        expect(cookie).not.toMatch(/; Domain=/);
      } finally {
        await local.close();
      }

      const deployed = await createTestApp({ COOKIE_SECURE: 'true' });
      try {
        const cookie = await cookieOf(deployed);
        expect(cookie).toMatch(/; HttpOnly/);
        expect(cookie).toMatch(/; Secure/);
        expect(cookie).toMatch(/; SameSite=Lax/);
      } finally {
        await deployed.close();
      }
    });

    it('answers a body that is too large with a problem and no stack', async () => {
      const test = await createTestApp();
      try {
        const response = await browser(test.app)
          .post(`${API}/auth/demo`)
          .send({ timezone: TIMEZONE, locale: 'en', padding: 'x'.repeat(200_000) })
          .expect(413);
        expect(response.headers['content-type']).toMatch(/application\/problem\+json/);
        expect(Object.keys(response.body as object).sort()).toEqual([
          'code',
          'detail',
          'status',
          'title',
          'type',
        ]);
        expect(JSON.stringify(response.body)).not.toMatch(/\bat\s|node_modules|\.ts:|\.js:/);
      } finally {
        await test.close();
      }
    });
  });
});
