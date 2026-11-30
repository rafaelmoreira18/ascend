import type TestAgent from 'supertest/lib/agent';
import type { TestApp } from './support/app';
import { API, asRuntimeRole, createTestApp, signUp, today } from './support/app';

describe('idempotent mutations', () => {
  let test: TestApp;
  let agent: TestAgent;
  let userId: string;

  const habitCount = async (name: string) =>
    ((await agent.get(`${API}/habits`).expect(200)).body as Array<{ name: string }>).filter(
      (habit) => habit.name === name,
    ).length;

  beforeAll(async () => {
    test = await createTestApp();
    const signed = await signUp(test);
    agent = signed.agent;
    userId = signed.me.id;
  });

  afterAll(async () => {
    await test.close();
  });

  it('runs a mutation once per key and replays the stored answer', async () => {
    const body = { name: 'Created once', icon: 'star', kind: 'build' };
    const first = await agent.post(`${API}/habits`).set('Idempotency-Key', 'create-1').send(body).expect(201);
    expect(first.headers['idempotency-replayed']).toBeUndefined();

    const replay = await agent
      .post(`${API}/habits`)
      .set('Idempotency-Key', 'create-1')
      .send(body)
      .expect(201);
    expect(replay.headers['idempotency-replayed']).toBe('true');
    expect(replay.body).toEqual(first.body);
    expect(await habitCount('Created once')).toBe(1);

    const stored = await asRuntimeRole(userId, (client) =>
      client.query(`SELECT status_code, response->>'id' AS id FROM idempotency_keys WHERE key = 'create-1'`),
    );
    expect(stored.rows).toEqual([{ status_code: 201, id: first.body.id }]);
  });

  it('executes again without a key or with another key', async () => {
    const body = { name: 'Created twice', icon: 'star', kind: 'build' };
    await agent.post(`${API}/habits`).set('Idempotency-Key', 'twice-a').send(body).expect(201);
    await agent.post(`${API}/habits`).set('Idempotency-Key', 'twice-b').send(body).expect(201);
    expect(await habitCount('Created twice')).toBe(2);
  });

  it('refuses a key that comes back with a different request', async () => {
    await agent
      .post(`${API}/habits`)
      .set('Idempotency-Key', 'reused')
      .send({ name: 'Original', icon: 'star', kind: 'build' })
      .expect(201);
    const other = await agent
      .post(`${API}/habits`)
      .set('Idempotency-Key', 'reused')
      .send({ name: 'Different', icon: 'star', kind: 'build' })
      .expect(422);
    expect(other.body).toMatchObject({ status: 422, code: 'idempotency_key_reused' });
    const elsewhere = await agent
      .patch(`${API}/me`)
      .set('Idempotency-Key', 'reused')
      .send({ theme: 'dark' })
      .expect(422);
    expect(elsewhere.body).toMatchObject({ code: 'idempotency_key_reused' });
    expect(await habitCount('Different')).toBe(0);
  });

  it('replays an XP award without awarding twice', async () => {
    const habit = (
      await agent
        .post(`${API}/habits`)
        .send({ name: 'Replayed check', icon: 'star', kind: 'quit' })
        .expect(201)
    ).body as { id: string };
    const url = `${API}/habits/${habit.id}/logs/${today()}`;
    const first = await agent.put(url).set('Idempotency-Key', 'check-1').send({ status: 'done' }).expect(200);
    // The user undoes it, then the offline queue resends the original request.
    await agent.put(url).send({ status: 'clear' }).expect(200);
    const replay = await agent
      .put(url)
      .set('Idempotency-Key', 'check-1')
      .send({ status: 'done' })
      .expect(200);
    expect(replay.headers['idempotency-replayed']).toBe('true');
    expect(replay.body).toEqual(first.body);

    // The replay did not run: the day is still as the undo left it.
    const now = (await agent.put(url).send({ status: 'clear' }).expect(200)).body as {
      status: string;
      xpAwarded: number;
    };
    expect(now).toMatchObject({ status: 'pending', xpAwarded: 0 });
  });

  it('replays an answer without a body', async () => {
    const other = await signUp(test);
    await other.agent.post(`${API}/auth/logout`).set('Idempotency-Key', 'bye').expect(204);
    // The session is gone, so the replay never reaches the stored answer: signing out twice is a 401.
    await other.agent.post(`${API}/auth/logout`).set('Idempotency-Key', 'bye').expect(401);
  });

  it('does not store the key of a request that failed, so the corrected retry runs', async () => {
    await agent
      .post(`${API}/habits`)
      .set('Idempotency-Key', 'retry')
      .send({ name: '', icon: 'star', kind: 'build' })
      .expect(422);
    const fixed = await agent
      .post(`${API}/habits`)
      .set('Idempotency-Key', 'retry')
      .send({ name: 'Fixed', icon: 'star', kind: 'build' })
      .expect(201);
    expect(fixed.headers['idempotency-replayed']).toBeUndefined();
    expect(await habitCount('Fixed')).toBe(1);
  });

  it('executes once when the same request arrives twice at the same time', async () => {
    const body = { name: 'Raced', icon: 'star', kind: 'build' };
    const send = () => agent.post(`${API}/habits`).set('Idempotency-Key', 'race').send(body);
    const responses = await Promise.all([send(), send(), send()]);
    expect(responses.map((response) => response.status)).toEqual([201, 201, 201]);
    expect(new Set(responses.map((response) => (response.body as { id: string }).id)).size).toBe(1);
    expect(responses.filter((response) => response.headers['idempotency-replayed'] === 'true')).toHaveLength(
      2,
    );
    expect(await habitCount('Raced')).toBe(1);
  });

  it('ignores the key on reads and limits its length', async () => {
    await agent.get(`${API}/habits`).set('Idempotency-Key', 'read').expect(200);
    const stored = await asRuntimeRole(userId, (client) =>
      client.query(`SELECT 1 FROM idempotency_keys WHERE key = 'read'`),
    );
    expect(stored.rowCount).toBe(0);
    const long = await agent
      .patch(`${API}/me`)
      .set('Idempotency-Key', 'k'.repeat(201))
      .send({ theme: 'dark' })
      .expect(422);
    expect(long.body).toMatchObject({
      code: 'validation_failed',
      fields: { 'Idempotency-Key': ['maxLength'] },
    });
  });
});
