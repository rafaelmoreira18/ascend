import { loadConfig } from './app-config';

const BASE = { DATABASE_URL: 'postgres://ascend_app:secret@localhost:5450/ascend' };

describe('loadConfig', () => {
  it('has development defaults that match docker compose', () => {
    const config = loadConfig(BASE);
    expect(config).toMatchObject({
      env: 'development',
      port: 3200,
      webOrigin: 'http://localhost:4400',
      sessionTtlDays: 30,
      guestTtlHours: 24,
      cookieSecure: false,
      trustProxy: 0,
      magicLinkPath: '/auth/link',
      originVerifySecret: null,
      offline: false,
    });
    expect(config.mail).toMatchObject({ driver: 'smtp', smtpHost: 'localhost', smtpPort: 1045 });
    expect(config.throttle).toEqual({ globalPerMinute: 300, demoPerHour: 10, magicLinkPerHour: 10 });
  });

  it('marks the cookie Secure in production unless told otherwise', () => {
    expect(loadConfig({ ...BASE, NODE_ENV: 'production' }).cookieSecure).toBe(true);
    expect(loadConfig({ ...BASE, NODE_ENV: 'production', COOKIE_SECURE: 'false' }).cookieSecure).toBe(false);
    expect(loadConfig({ ...BASE, COOKIE_SECURE: 'true' }).cookieSecure).toBe(true);
  });

  it('reads overrides and trims the trailing slash of the origin', () => {
    const config = loadConfig({
      ...BASE,
      API_PORT: '8080',
      WEB_ORIGIN: 'https://ascend.example.com/',
      TRUST_PROXY_HOPS: '2',
      MAIL_DRIVER: 'ses',
      SES_REGION: 'us-east-1',
      THROTTLE_DEMO_PER_HOUR: '3',
    });
    expect(config).toMatchObject({ port: 8080, webOrigin: 'https://ascend.example.com', trustProxy: 2 });
    expect(config.mail).toMatchObject({ driver: 'ses', sesRegion: 'us-east-1' });
    expect(config.throttle.demoPerHour).toBe(3);
  });

  it('fails fast on a missing database or a bad value', () => {
    expect(() => loadConfig({})).toThrow('DATABASE_URL is required');
    expect(() => loadConfig({ ...BASE, API_PORT: 'http' })).toThrow('API_PORT');
    expect(() => loadConfig({ ...BASE, MAIL_DRIVER: 'pigeon' })).toThrow('MAIL_DRIVER');
    expect(loadConfig({ ASCEND_OFFLINE: '1' }).offline).toBe(true);
  });
});
