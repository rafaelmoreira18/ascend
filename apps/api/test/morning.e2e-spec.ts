import { addDays } from '@ascend/domain';
import type TestAgent from 'supertest/lib/agent';
import type { TestApp } from './support/app';
import { API, asRuntimeRole, browser, createTestApp, signUp, today } from './support/app';
import type { Habit } from './support/habits';
import { habitClient } from './support/habits';

interface MorningSession {
  day: string;
  gratitudes: string[];
  outcomes: string[];
  durationSeconds: number;
  completedAt: string | null;
  xpAwarded: number;
  progress?: { xp: number; level: number };
}

interface TodayView {
  morning: { completed: boolean };
  summary: { perfectDay: boolean };
  habits: Array<Habit & { today: { status: string } }>;
}

describe('morning session', () => {
  let test: TestApp;
  let agent: TestAgent;
  let userId: string;
  const day = today();
  const { list, xp } = habitClient(() => agent);

  beforeAll(async () => {
    test = await createTestApp();
  });

  afterAll(async () => {
    await test.close();
  });

  /** A new member: the two system habits and nothing else. */
  beforeEach(async () => {
    const signed = await signUp(test);
    agent = signed.agent;
    userId = signed.me.id;
  });

  const get = async (on = day) =>
    (await agent.get(`${API}/morning-sessions/${on}`).expect(200)).body as MorningSession;
  const put = async (body: Record<string, unknown>, on = day) =>
    (await agent.put(`${API}/morning-sessions/${on}`).send(body).expect(200)).body as MorningSession;
  const todayView = async () => (await agent.get(`${API}/today?day=${day}`).expect(200)).body as TodayView;
  const morningHabit = async () => (await todayView()).habits.find((habit) => habit.systemKey === 'morning');

  it('answers with an empty session before anything is saved', async () => {
    expect(await get()).toEqual({
      day,
      gratitudes: [],
      outcomes: [],
      durationSeconds: 0,
      completedAt: null,
      xpAwarded: 0,
    });
  });

  it('saves step by step without finishing', async () => {
    const before = await xp();
    const first = await put({ gratitudes: ['  A quiet morning ', '', 'My health'], durationSeconds: 130 });
    expect(first).toMatchObject({
      day,
      gratitudes: ['A quiet morning', 'My health'],
      outcomes: [],
      durationSeconds: 130,
      completedAt: null,
      xpAwarded: 0,
      progress: { xp: before },
    });

    // What is not sent keeps its value, and the clock never goes back.
    const second = await put({
      outcomes: ['Ship the slice', 'Train', 'Call my mother'],
      durationSeconds: 90,
    });
    expect(second).toMatchObject({
      gratitudes: ['A quiet morning', 'My health'],
      outcomes: ['Ship the slice', 'Train', 'Call my mother'],
      durationSeconds: 130,
      completedAt: null,
    });
    expect(await get()).toEqual({ ...second, progress: undefined });
    expect((await todayView()).morning.completed).toBe(false);
    expect((await morningHabit())?.today.status).toBe('pending');
  });

  it('finishing awards the XP once and marks the morning habit', async () => {
    const before = await xp();
    const done = await put({
      gratitudes: ['One', 'Two', 'Three'],
      outcomes: ['A', 'B', 'C'],
      durationSeconds: 600,
      completed: true,
    });
    expect(done.completedAt).not.toBeNull();
    expect(done.xpAwarded).toBe(20);
    expect(done.progress?.xp).toBe(before + 20);

    const view = await todayView();
    expect(view.morning.completed).toBe(true);
    expect(view.habits.find((habit) => habit.systemKey === 'morning')?.today.status).toBe('done');
    // The learn habit is still open, so the day is not perfect.
    expect(view.summary.perfectDay).toBe(false);

    // The offline queue may replay it, and the session may be reopened: nothing is paid twice or undone.
    const again = await put({ completed: true, durationSeconds: 640 });
    expect(again).toMatchObject({ completedAt: done.completedAt, xpAwarded: 20, durationSeconds: 640 });
    const reopened = await put({ completed: false, outcomes: ['Only this'] });
    expect(reopened).toMatchObject({ completedAt: done.completedAt, outcomes: ['Only this'], xpAwarded: 20 });
    expect(await xp()).toBe(before + 20);

    const events = await asRuntimeRole(
      userId,
      async (client) =>
        (await client.query(`SELECT amount FROM xp_events WHERE source_type = 'morning'`)).rows as Array<{
          amount: number;
        }>,
    );
    expect(events).toEqual([{ amount: 20 }]);
  });

  it('replays a request with the same idempotency key', async () => {
    const send = () =>
      agent
        .put(`${API}/morning-sessions/${day}`)
        .set('Idempotency-Key', 'morning-replay-1')
        .send({ gratitudes: ['Coffee'], completed: true })
        .expect(200);
    const first = await send();
    const second = await send();
    expect(second.headers['idempotency-replayed']).toBe('true');
    expect(second.body).toEqual(first.body);
  });

  it('completes a perfect day when it was the last habit open', async () => {
    const habits = await list();
    const learn = habits.find((habit) => habit.systemKey === 'learn')!;
    await agent.post(`${API}/habits/${learn.id}/archive`).expect(200);
    const before = await xp();
    const done = await put({ completed: true });
    // 20 for the session and 25 for the perfect day; the habit itself is worth nothing.
    expect(done.progress?.xp).toBe(before + 45);
    expect((await todayView()).summary.perfectDay).toBe(true);
  });

  it('still finishes when the user archived the morning habit', async () => {
    const habit = (await list()).find((item) => item.systemKey === 'morning')!;
    await agent.post(`${API}/habits/${habit.id}/archive`).expect(200);
    const before = await xp();
    const done = await put({ completed: true });
    expect(done).toMatchObject({ xpAwarded: 20, progress: { xp: before + 20 } });
  });

  it('keeps one session per day', async () => {
    const yesterday = addDays(day, -1);
    await put({ gratitudes: ['Yesterday'], completed: true }, yesterday);
    await put({ gratitudes: ['Today'] });
    expect((await get(yesterday)).gratitudes).toEqual(['Yesterday']);
    expect(await get()).toMatchObject({ gratitudes: ['Today'], completedAt: null });
    const count = await asRuntimeRole(
      userId,
      async (client) =>
        (await client.query('SELECT count(*)::int AS n FROM morning_sessions')).rows[0].n as number,
    );
    expect(count).toBe(2);
  });

  it('validates the body and the day', async () => {
    const send = (body: Record<string, unknown>, on = day) =>
      agent.put(`${API}/morning-sessions/${on}`).send(body);
    expect((await send({ gratitudes: ['1', '2', '3', '4'] }).expect(422)).body).toMatchObject({
      code: 'validation_failed',
      fields: { gratitudes: ['arrayMaxSize'] },
    });
    expect((await send({ outcomes: ['x'.repeat(281)] }).expect(422)).body.fields).toEqual({
      outcomes: ['maxLength'],
    });
    await send({ gratitudes: 'thanks' }).expect(422);
    await send({ gratitudes: [1, 2] }).expect(422);
    await send({ durationSeconds: -1 }).expect(422);
    await send({ durationSeconds: 1.5 }).expect(422);
    await send({ completed: 'yes' }).expect(422);
    await send({ mood: 'great' }).expect(422);
    expect((await send({}, '2026-02-30').expect(422)).body.fields).toEqual({ day: ['isDay'] });
    expect((await send({}, addDays(day, -8)).expect(422)).body.code).toBe('day_out_of_range');
    expect((await send({}, addDays(day, 2)).expect(422)).body.code).toBe('day_out_of_range');
    await agent.get(`${API}/morning-sessions/${addDays(day, -30)}`).expect(422);
    // Four blank lines are no lines at all.
    expect((await send({ gratitudes: ['', ' ', '', ''] }).expect(200)).body.gratitudes).toEqual([]);
  });

  it('needs a session and the CSRF header', async () => {
    await browser(test.app).get(`${API}/morning-sessions/${day}`).expect(401);
    await browser(test.app).put(`${API}/morning-sessions/${day}`).send({}).expect(401);
    await agent.put(`${API}/morning-sessions/${day}`).unset('X-Requested-With').send({}).expect(403);
  });

  it('keeps the sessions of two users apart', async () => {
    await put({ gratitudes: ['Mine'], completed: true });
    const mine = userId;
    const other = await signUp(test);
    const theirs = (await other.agent.get(`${API}/morning-sessions/${day}`).expect(200))
      .body as MorningSession;
    expect(theirs).toMatchObject({ gratitudes: [], completedAt: null, xpAwarded: 0 });
    await other.agent
      .put(`${API}/morning-sessions/${day}`)
      .send({ gratitudes: ['Theirs'] })
      .expect(200);
    expect((await get()).gratitudes).toEqual(['Mine']);

    const seen = await asRuntimeRole(other.me.id, async (client) => ({
      rows: (await client.query('SELECT gratitudes FROM morning_sessions')).rows as Array<{
        gratitudes: string[];
      }>,
      changed: (
        await client.query(`UPDATE morning_sessions SET gratitudes = '{hacked}' WHERE user_id = $1`, [mine])
      ).rowCount,
    }));
    expect(seen).toEqual({ rows: [{ gratitudes: ['Theirs'] }], changed: 0 });
  });
});
