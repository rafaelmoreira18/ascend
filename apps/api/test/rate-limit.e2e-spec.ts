import type { TestApp } from './support/app';
import { API, TIMEZONE, browser, createTestApp, uniqueEmail } from './support/app';

describe('rate limits', () => {
  let test: TestApp;

  beforeAll(async () => {
    test = await createTestApp({
      THROTTLE_DEMO_PER_HOUR: '2',
      THROTTLE_MAGIC_LINK_PER_HOUR: '3',
      THROTTLE_GLOBAL_PER_MINUTE: '12',
    });
  });

  afterAll(async () => {
    await test.close();
  });

  it('limits demo creation per IP', async () => {
    const create = () =>
      browser(test.app).post(`${API}/auth/demo`).send({ timezone: TIMEZONE, locale: 'en' });
    await create().expect(201);
    await create().expect(201);
    const limited = await create().expect(429);
    expect(limited.headers['content-type']).toMatch(/application\/problem\+json/);
    expect(limited.body).toMatchObject({
      type: 'urn:ascend:problem:rate_limited',
      status: 429,
      code: 'rate_limited',
    });
    expect(limited.headers['retry-after']).toBeDefined();
  });

  it('limits magic-link requests per IP, on their own counter', async () => {
    const before = test.mailer.outbox.length;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await browser(test.app).post(`${API}/auth/magic-link`).send({ email: uniqueEmail() }).expect(202);
    }
    const limited = await browser(test.app)
      .post(`${API}/auth/magic-link`)
      .send({ email: uniqueEmail() })
      .expect(429);
    expect(limited.body).toMatchObject({ code: 'rate_limited' });
    expect(test.mailer.outbox.length).toBe(before + 3);
  });

  it('has a global ceiling for every other route, and leaves the health check out of it', async () => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 14; attempt += 1) {
      statuses.push((await browser(test.app).get(`${API}/me`)).status);
    }
    expect(statuses.slice(0, 12).every((status) => status === 401)).toBe(true);
    expect(statuses.slice(12)).toEqual([429, 429]);
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await browser(test.app).get(`${API}/health`).expect(200);
    }
  });
});
