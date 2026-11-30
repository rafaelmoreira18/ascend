import { GuestPurgeService } from '../src/modules/auth/guest-purge.service';
import type { Me, TestApp } from './support/app';
import {
  API,
  TIMEZONE,
  asOwner,
  asRuntimeRole,
  browser,
  createTestApp,
  lastLinkToken,
  signUp,
  startDemo,
  uniqueEmail,
} from './support/app';

describe('auth', () => {
  let test: TestApp;

  beforeAll(async () => {
    test = await createTestApp();
  });

  afterAll(async () => {
    await test.close();
  });

  describe('demo', () => {
    it('creates a seeded guest and signs in with a hardened cookie', async () => {
      const agent = browser(test.app);
      const response = await agent
        .post(`${API}/auth/demo`)
        .send({ timezone: TIMEZONE, locale: 'pt-BR' })
        .expect(201);
      const me = response.body as Me;

      expect(me).toMatchObject({
        kind: 'guest',
        email: null,
        locale: 'pt-BR',
        timezone: TIMEZONE,
        displayName: 'Visitante',
      });
      expect(me.onboarded).toBe(true);
      expect(me.progress.xp).toBeGreaterThan(2000);
      expect(me.progress.level).toBeGreaterThanOrEqual(3);
      const hoursLeft = (new Date(me.expiresAt!).getTime() - Date.now()) / 3_600_000;
      expect(hoursLeft).toBeGreaterThan(23.9);
      expect(hoursLeft).toBeLessThanOrEqual(24);

      const cookie = (response.headers['set-cookie'] as unknown as string[])[0]!;
      expect(cookie).toMatch(/^ascend_sid=[\w-]{43};/);
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Lax/);
      expect(cookie).toMatch(/Path=\//);

      const again = await agent.get(`${API}/me`).expect(200);
      expect(again.body).toEqual(me);
    });

    it('stores only the hash of the session token', async () => {
      const agent = browser(test.app);
      const response = await agent
        .post(`${API}/auth/demo`)
        .send({ timezone: TIMEZONE, locale: 'en' })
        .expect(201);
      const token = /ascend_sid=([\w-]+)/.exec(
        (response.headers['set-cookie'] as unknown as string[])[0]!,
      )![1]!;
      const rows = await asOwner<{ token_hash: Buffer }>(
        'SELECT token_hash FROM sessions WHERE user_id = $1',
        [(response.body as Me).id],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]!.token_hash).toHaveLength(32);
      expect(rows[0]!.token_hash.toString('base64url')).not.toBe(token);
    });

    it('gives each visitor an account of their own', async () => {
      const first = await startDemo(test);
      const second = await startDemo(test);
      expect(first.me.id).not.toBe(second.me.id);
    });

    it('validates the body', async () => {
      const response = await browser(test.app)
        .post(`${API}/auth/demo`)
        .send({ timezone: 'Mars/Olympus', locale: 'fr' })
        .expect(422);
      expect(response.headers['content-type']).toMatch(/application\/problem\+json/);
      expect(response.body).toMatchObject({
        status: 422,
        code: 'validation_failed',
        fields: { timezone: ['isTimeZone'], locale: ['isIn'] },
      });
    });
  });

  describe('session', () => {
    it('rejects requests without a session', async () => {
      const response = await browser(test.app).get(`${API}/me`).expect(401);
      expect(response.body).toMatchObject({ status: 401, code: 'unauthenticated' });
    });

    it('rejects a cookie that names no session', async () => {
      await browser(test.app).get(`${API}/me`).set('Cookie', 'ascend_sid=not-a-real-token').expect(401);
    });

    it('rejects an expired session', async () => {
      const { agent, me } = await startDemo(test);
      await asOwner(`UPDATE sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1`, [
        me.id,
      ]);
      await agent.get(`${API}/me`).expect(401);
    });

    describe('sliding expiry', () => {
      const DAY = 86_400_000;
      const expiry = async (userId: string) =>
        (
          await asOwner<{ expires_at: Date }>('SELECT expires_at FROM sessions WHERE user_id = $1', [userId])
        )[0]!.expires_at.getTime();
      const cookies = (response: { headers: Record<string, unknown> }) =>
        (response.headers['set-cookie'] as string[] | undefined) ?? [];

      it('extends a session in use to the full TTL and sends the cookie again with the new expiry', async () => {
        const { agent, me } = await signUp(test);
        const signIn = await expiry(me.id);
        expect(Math.abs(signIn - (Date.now() + 30 * DAY))).toBeLessThan(60_000);
        // As if the member had signed in twenty days ago.
        await asOwner(`UPDATE sessions SET expires_at = now() + interval '10 days' WHERE user_id = $1`, [
          me.id,
        ]);
        const token = (
          await asOwner<{ token_hash: Buffer }>('SELECT token_hash FROM sessions WHERE user_id = $1', [me.id])
        )[0]!.token_hash;

        const response = await agent.get(`${API}/me`).expect(200);
        const renewed = await expiry(me.id);
        expect(Math.abs(renewed - (Date.now() + 30 * DAY))).toBeLessThan(60_000);
        const [cookie] = cookies(response);
        expect(cookies(response)).toHaveLength(1);
        expect(cookie).toMatch(/^ascend_sid=[\w-]+; Path=\/; Expires=[^;]+; HttpOnly; SameSite=Lax$/);
        expect(Math.abs(new Date(/Expires=([^;]+)/.exec(cookie!)![1]!).getTime() - renewed)).toBeLessThan(
          1000,
        );
        // The same session, not a new one: the token did not change.
        const after = await asOwner<{ token_hash: Buffer }>(
          'SELECT token_hash FROM sessions WHERE user_id = $1',
          [me.id],
        );
        expect(after).toHaveLength(1);
        expect(after[0]!.token_hash.equals(token)).toBe(true);
        // The renewed cookie is the one the browser now holds, and it works.
        await agent.get(`${API}/me`).expect(200);
      });

      it('writes at most once a day: a session renewed less than a day ago is left alone', async () => {
        const { agent, me } = await signUp(test);
        const untouched = await agent.get(`${API}/me`).expect(200);
        expect(cookies(untouched)).toHaveLength(0);

        await asOwner(
          `UPDATE sessions SET expires_at = now() + interval '30 days' - interval '23 hours' WHERE user_id = $1`,
          [me.id],
        );
        const before = await expiry(me.id);
        expect(cookies(await agent.get(`${API}/me`).expect(200))).toHaveLength(0);
        expect(await expiry(me.id)).toBe(before);

        await asOwner(
          `UPDATE sessions SET expires_at = now() + interval '30 days' - interval '25 hours' WHERE user_id = $1`,
          [me.id],
        );
        expect(cookies(await agent.get(`${API}/me`).expect(200))).toHaveLength(1);
        expect(await expiry(me.id)).toBeGreaterThan(before);
        // Extended a moment ago: the next requests write nothing.
        expect(cookies(await agent.patch(`${API}/me`).send({ theme: 'dark' }).expect(200))).toHaveLength(0);
      });

      it('does not bring an expired session back, and never extends a guest beyond the guest', async () => {
        const member = await signUp(test);
        await asOwner(`UPDATE sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1`, [
          member.me.id,
        ]);
        expect(cookies(await member.agent.get(`${API}/me`).expect(401))).toHaveLength(0);
        expect(await expiry(member.me.id)).toBeLessThan(Date.now());

        // A guest's session was issued as long as the guest: there is nothing to extend it to.
        const guest = await startDemo(test);
        const guestEnds = new Date(guest.me.expiresAt!).getTime();
        expect(await expiry(guest.me.id)).toBe(guestEnds);
        expect(cookies(await guest.agent.get(`${API}/me`).expect(200))).toHaveLength(0);
        expect(await expiry(guest.me.id)).toBe(guestEnds);
      });
    });

    it('requires the X-Requested-With header on mutations', async () => {
      const { agent } = await startDemo(test);
      const response = await agent
        .patch(`${API}/me`)
        .unset('X-Requested-With')
        .send({ theme: 'dark' })
        .expect(403);
      expect(response.body).toMatchObject({ code: 'forbidden' });
      await agent.get(`${API}/me`).unset('X-Requested-With').expect(200);
    });

    it('logs out: the cookie is cleared and the session is gone', async () => {
      const { agent, me } = await startDemo(test);
      const response = await agent.post(`${API}/auth/logout`).expect(204);
      expect((response.headers['set-cookie'] as unknown as string[])[0]).toMatch(/^ascend_sid=;/);
      await agent.get(`${API}/me`).expect(401);
      expect(await asOwner('SELECT 1 FROM sessions WHERE user_id = $1', [me.id])).toHaveLength(0);
    });
  });

  describe('magic link', () => {
    it('signs up a new member with the default areas and the two system habits', async () => {
      const email = uniqueEmail('ana.souza');
      const agent = browser(test.app);
      const requested = await agent
        .post(`${API}/auth/magic-link`)
        .send({ email: `  ${email.toUpperCase()} ` })
        .expect(202);
      expect(requested.body).toEqual({});

      const mail = test.mailer.outbox.at(-1)!;
      expect(mail.to).toBe(email);
      expect(mail.text).toContain('http://localhost:4400/auth/link#token=');

      const consumed = await agent
        .post(`${API}/auth/magic-link/consume`)
        .send({ token: lastLinkToken(test, email), timezone: TIMEZONE, locale: 'pt-BR' })
        .expect(200);
      const me = consumed.body as Me;
      expect(me).toMatchObject({
        kind: 'member',
        email,
        locale: 'pt-BR',
        timezone: TIMEZONE,
        expiresAt: null,
        onboarded: false,
      });
      expect(me.displayName).toMatch(/^Ana Souza/);
      expect(me.progress).toMatchObject({ xp: 0, level: 1, title: 'Recruit' });

      const habits = (await agent.get(`${API}/habits`).expect(200)).body as Array<{
        systemKey: string | null;
        name: string;
      }>;
      expect(habits.map((habit) => habit.systemKey)).toEqual(['morning', 'learn']);
      expect(habits.map((habit) => habit.name)).toEqual(['Sessão da manhã', 'Aprender']);
      const areas = await asRuntimeRole(me.id, (client) =>
        client.query('SELECT key FROM life_areas ORDER BY position'),
      );
      expect(areas.rows.map((row: { key: string }) => row.key)).toEqual([
        'health',
        'emotional',
        'intellectual',
        'career',
        'financial',
        'family',
        'relationship',
        'social',
        'spiritual',
        'contribution',
        'leisure',
      ]);
    });

    it('stores only the hash of the link token', async () => {
      const email = uniqueEmail();
      await browser(test.app).post(`${API}/auth/magic-link`).send({ email }).expect(202);
      const token = lastLinkToken(test, email);
      const rows = await asOwner<{ token_hash: Buffer }>(
        'SELECT token_hash FROM login_tokens WHERE email = $1',
        [email],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]!.token_hash.toString('base64url')).not.toBe(token);
      expect(rows[0]!.token_hash.toString('utf8')).not.toContain(token);
    });

    it('works once', async () => {
      const email = uniqueEmail();
      const agent = browser(test.app);
      await agent.post(`${API}/auth/magic-link`).send({ email }).expect(202);
      const token = lastLinkToken(test, email);
      await agent.post(`${API}/auth/magic-link/consume`).send({ token }).expect(200);
      const second = await browser(test.app)
        .post(`${API}/auth/magic-link/consume`)
        .send({ token })
        .expect(410);
      expect(second.body).toMatchObject({ status: 410, code: 'link_invalid' });
    });

    it('lets only one of two simultaneous requests in', async () => {
      const email = uniqueEmail();
      await browser(test.app).post(`${API}/auth/magic-link`).send({ email }).expect(202);
      const token = lastLinkToken(test, email);
      const statuses = await Promise.all(
        [1, 2].map(
          async () => (await browser(test.app).post(`${API}/auth/magic-link/consume`).send({ token })).status,
        ),
      );
      expect(statuses.sort()).toEqual([200, 410]);
    });

    it('expires after 15 minutes', async () => {
      const email = uniqueEmail();
      const agent = browser(test.app);
      await agent.post(`${API}/auth/magic-link`).send({ email }).expect(202);
      const [row] = await asOwner<{ minutes: number }>(
        `SELECT round(extract(epoch FROM expires_at - created_at) / 60)::int AS minutes FROM login_tokens WHERE email = $1`,
        [email],
      );
      expect(row!.minutes).toBe(15);

      await asOwner(`UPDATE login_tokens SET expires_at = now() - interval '1 second' WHERE email = $1`, [
        email,
      ]);
      const response = await agent
        .post(`${API}/auth/magic-link/consume`)
        .send({ token: lastLinkToken(test, email) })
        .expect(410);
      expect(response.body).toMatchObject({ code: 'link_invalid' });
    });

    it('rejects a token that was never issued', async () => {
      await browser(test.app)
        .post(`${API}/auth/magic-link/consume`)
        .send({ token: 'x'.repeat(43) })
        .expect(410);
      await browser(test.app).post(`${API}/auth/magic-link/consume`).send({ token: 'short' }).expect(422);
    });

    it('answers the same for a known and an unknown address', async () => {
      const { me } = await signUp(test);
      const known = await browser(test.app)
        .post(`${API}/auth/magic-link`)
        .send({ email: me.email })
        .expect(202);
      const unknown = await browser(test.app)
        .post(`${API}/auth/magic-link`)
        .send({ email: uniqueEmail('nobody') })
        .expect(202);
      expect(known.body).toEqual(unknown.body);
      await browser(test.app).post(`${API}/auth/magic-link`).send({ email: 'not-an-address' }).expect(422);
    });

    it('signs an existing member in again, on the same account', async () => {
      const email = uniqueEmail();
      const first = await signUp(test, email);
      const second = await signUp(test, email);
      expect(second.me.id).toBe(first.me.id);
      // Both devices stay signed in.
      await first.agent.get(`${API}/me`).expect(200);
      await second.agent.get(`${API}/me`).expect(200);
    });

    it('stops sending to an address that is being flooded, without saying so', async () => {
      const email = uniqueEmail('flood');
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await browser(test.app).post(`${API}/auth/magic-link`).send({ email }).expect(202);
      }
      expect(test.mailer.outbox.filter((mail) => mail.to === email)).toHaveLength(3);
    });

    it('turns a guest into a member and keeps the data', async () => {
      const guest = await startDemo(test);
      const before = (await guest.agent.get(`${API}/habits`).expect(200)).body as unknown[];
      const email = uniqueEmail('keeper');

      await guest.agent.post(`${API}/auth/magic-link`).send({ email }).expect(202);
      // The link is opened on another device: the upgrade follows the link, not the cookie.
      const other = browser(test.app);
      const consumed = await other
        .post(`${API}/auth/magic-link/consume`)
        .send({ token: lastLinkToken(test, email) })
        .expect(200);
      const me = consumed.body as Me;

      expect(me).toMatchObject({ id: guest.me.id, kind: 'member', email, expiresAt: null, onboarded: true });
      expect(me.displayName).toMatch(/^Keeper/);
      expect(me.progress.xp).toBe(guest.me.progress.xp);
      expect((await other.get(`${API}/habits`).expect(200)).body).toEqual(before);
    });
  });

  describe('profile', () => {
    it('updates preferences', async () => {
      const { agent } = await signUp(test);
      const response = await agent
        .patch(`${API}/me`)
        .send({
          displayName: '  Rafa  ',
          locale: 'pt-BR',
          timezone: 'Europe/Lisbon',
          theme: 'dark',
          soundEnabled: false,
        })
        .expect(200);
      expect(response.body).toMatchObject({
        displayName: 'Rafa',
        locale: 'pt-BR',
        timezone: 'Europe/Lisbon',
        theme: 'dark',
        soundEnabled: false,
      });
      const partial = await agent.patch(`${API}/me`).send({ theme: 'light' }).expect(200);
      expect(partial.body).toMatchObject({ displayName: 'Rafa', theme: 'light', soundEnabled: false });
    });

    it('rejects invalid values and unknown properties', async () => {
      const { agent } = await signUp(test);
      const response = await agent
        .patch(`${API}/me`)
        .send({ timezone: 'Nowhere/City', theme: 'neon', displayName: '', email: 'other@example.com' })
        .expect(422);
      expect(response.body).toMatchObject({
        code: 'validation_failed',
        fields: {
          timezone: ['isTimeZone'],
          theme: ['isIn'],
          displayName: expect.arrayContaining(['isNotEmpty']),
          email: ['whitelistValidation'],
        },
      });
    });

    it('deletes the account and everything it owns', async () => {
      const { agent, me } = await startDemo(test);
      const response = await agent.delete(`${API}/me`).expect(204);
      expect((response.headers['set-cookie'] as unknown as string[])[0]).toMatch(/^ascend_sid=;/);
      await agent.get(`${API}/me`).expect(401);

      expect(await asOwner('SELECT 1 FROM users WHERE id = $1', [me.id])).toHaveLength(0);
      expect(await asOwner('SELECT 1 FROM sessions WHERE user_id = $1', [me.id])).toHaveLength(0);
      const left = await asRuntimeRole(me.id, async (client) => {
        const counts: Record<string, number> = {};
        for (const table of [
          'habits',
          'habit_logs',
          'xp_events',
          'goals',
          'goal_tasks',
          'life_areas',
          'wheel_scores',
          'morning_sessions',
        ]) {
          counts[table] = Number((await client.query(`SELECT count(*) FROM ${table}`)).rows[0].count);
        }
        return counts;
      });
      expect(Object.values(left).every((count) => count === 0)).toBe(true);
    });
  });

  describe('guest purge', () => {
    it('removes expired guests with all their data and leaves the others', async () => {
      const expired = await startDemo(test);
      const alive = await startDemo(test);
      const member = await signUp(test);
      await asOwner(`UPDATE users SET expires_at = now() - interval '1 minute' WHERE id = $1`, [
        expired.me.id,
      ]);

      // Past its time the account is already unusable, even before the purge runs.
      await expired.agent.get(`${API}/me`).expect(401);

      const result = await test.app.get(GuestPurgeService).purge();
      expect(result.guests).toBeGreaterThanOrEqual(1);

      expect(await asOwner('SELECT 1 FROM users WHERE id = $1', [expired.me.id])).toHaveLength(0);
      const orphans = await asRuntimeRole(expired.me.id, (client) =>
        client.query('SELECT count(*)::int AS count FROM habit_logs'),
      );
      expect(orphans.rows[0].count).toBe(0);
      await alive.agent.get(`${API}/me`).expect(200);
      await member.agent.get(`${API}/me`).expect(200);
    });
  });

  it('exposes a health check without a session', async () => {
    const response = await browser(test.app).get(`${API}/health`).expect(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});
