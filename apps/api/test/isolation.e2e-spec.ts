import type { Client } from 'pg';
import { uuidv7 } from '../src/common/ids';
import type { Signed, TestApp } from './support/app';
import { API, asRuntimeRole, browser, createTestApp, startDemo, today } from './support/app';

/** Every table that holds rows of a user. The demo fills most of them for both users. */
const USER_TABLES = [
  'life_areas',
  'wheel_assessments',
  'wheel_scores',
  'goals',
  'goal_tasks',
  'habits',
  'habit_logs',
  'xp_events',
  'morning_sessions',
  'idempotency_keys',
  'files',
  'vision_items',
  'podcast_follows',
  'listening_progress',
  'queue_items',
  'listening_days',
];
const SEEDED_TABLES = USER_TABLES.slice(0, 10);

interface Habit {
  id: string;
  name: string;
  kind: string;
  lifeAreaId: string | null;
}

describe('isolation between two users', () => {
  let test: TestApp;
  let alice: Signed;
  let bob: Signed;
  let bobHabits: Habit[];

  const count = async (client: Client, table: string, where = 'true', params: unknown[] = []) =>
    Number((await client.query(`SELECT count(*) FROM ${table} WHERE ${where}`, params)).rows[0].count);

  beforeAll(async () => {
    test = await createTestApp();
    alice = await startDemo(test);
    bob = await startDemo(test);
    // One idempotent mutation each, so that idempotency_keys has a row per user as well.
    for (const user of [alice, bob]) {
      await user.agent
        .patch(`${API}/me`)
        .set('Idempotency-Key', `seed-${user.me.id}`)
        .send({ theme: 'dark' })
        .expect(200);
    }
    bobHabits = (await bob.agent.get(`${API}/habits`).expect(200)).body as Habit[];
  });

  afterAll(async () => {
    await test.close();
  });

  describe('through the API', () => {
    it("lists only the caller's habits", async () => {
      const aliceHabits = (await alice.agent.get(`${API}/habits`).expect(200)).body as Habit[];
      const bobIds = new Set(bobHabits.map((habit) => habit.id));
      expect(aliceHabits.length).toBe(bobHabits.length);
      expect(aliceHabits.some((habit) => bobIds.has(habit.id))).toBe(false);

      const aliceToday = (await alice.agent.get(`${API}/today`).expect(200)).body as {
        habits: Habit[];
        tasks: Array<{ id: string }>;
      };
      const bobToday = (await bob.agent.get(`${API}/today`).expect(200)).body as {
        habits: Habit[];
        tasks: Array<{ id: string }>;
      };
      expect(aliceToday.habits.some((habit) => bobIds.has(habit.id))).toBe(false);
      const bobTasks = new Set(bobToday.tasks.map((task) => task.id));
      expect(aliceToday.tasks.length).toBeGreaterThan(0);
      expect(aliceToday.tasks.some((task) => bobTasks.has(task.id))).toBe(false);
    });

    it("answers 404 to every write on another user's habit, and changes nothing", async () => {
      const target = bobHabits.find((habit) => habit.kind === 'build' && habit.name === 'Track spending')!;
      const day = today();

      for (const response of [
        await alice.agent.patch(`${API}/habits/${target.id}`).send({ name: 'Hacked' }),
        await alice.agent.post(`${API}/habits/${target.id}/archive`),
        await alice.agent.post(`${API}/habits/${target.id}/restore`),
        await alice.agent.put(`${API}/habits/${target.id}/logs/${day}`).send({ status: 'done' }),
      ]) {
        expect(response.status).toBe(404);
        expect(response.body).toMatchObject({ code: 'not_found' });
      }

      const after = (await bob.agent.get(`${API}/habits`).expect(200)).body as Habit[];
      expect(after).toEqual(bobHabits);
      const bobDay = (await bob.agent.get(`${API}/today`).expect(200)).body as {
        habits: Array<{ id: string; today: { status: string } }>;
      };
      expect(bobDay.habits.find((habit) => habit.id === target.id)!.today.status).toBe('pending');
    });

    it("refuses to link a habit to another user's life area", async () => {
      const foreignArea = bobHabits.find((habit) => habit.lifeAreaId)!.lifeAreaId;
      const response = await alice.agent
        .post(`${API}/habits`)
        .send({ name: 'Borrowed area', icon: 'star', kind: 'build', lifeAreaId: foreignArea })
        .expect(422);
      expect(response.body).toMatchObject({
        code: 'validation_failed',
        fields: { lifeAreaId: ['notFound'] },
      });
    });

    it('keeps idempotency keys per user', async () => {
      const key = 'shared-key-between-users';
      const body = { name: 'Same key', icon: 'star', kind: 'build' };
      const first = await alice.agent
        .post(`${API}/habits`)
        .set('Idempotency-Key', key)
        .send(body)
        .expect(201);
      const second = await bob.agent.post(`${API}/habits`).set('Idempotency-Key', key).send(body).expect(201);
      expect(second.body.id).not.toBe(first.body.id);
      expect(second.headers['idempotency-replayed']).toBeUndefined();
    });

    it('does not let one session act for another account', async () => {
      const stranger = browser(test.app);
      await stranger.get(`${API}/habits`).expect(401);
      await stranger.get(`${API}/today`).expect(401);
    });
  });

  describe('through SQL, as the runtime role', () => {
    it('has data for both users in the seeded tables', async () => {
      for (const user of [alice, bob]) {
        await asRuntimeRole(user.me.id, async (client) => {
          for (const table of SEEDED_TABLES) expect(await count(client, table)).toBeGreaterThan(0);
        });
      }
    });

    it('shows a user only their own rows, in every user-owned table', async () => {
      await asRuntimeRole(alice.me.id, async (client) => {
        for (const table of USER_TABLES) {
          expect(await count(client, table, 'user_id = $1', [bob.me.id])).toBe(0);
          expect(await count(client, table, 'user_id <> $1', [alice.me.id])).toBe(0);
        }
      });
    });

    it('shows nothing when no user is set', async () => {
      await asRuntimeRole(null, async (client) => {
        for (const table of USER_TABLES) expect(await count(client, table)).toBe(0);
      });
    });

    it("does not update or delete another user's rows", async () => {
      const bobHabit = bobHabits[0]!.id;
      await asRuntimeRole(alice.me.id, async (client) => {
        expect(
          (await client.query(`UPDATE habits SET name = 'Hacked' WHERE id = $1`, [bobHabit])).rowCount,
        ).toBe(0);
        expect((await client.query('DELETE FROM habits WHERE id = $1', [bobHabit])).rowCount).toBe(0);
        expect((await client.query('DELETE FROM habit_logs WHERE user_id = $1', [bob.me.id])).rowCount).toBe(
          0,
        );
        expect((await client.query('DELETE FROM xp_events WHERE user_id = $1', [bob.me.id])).rowCount).toBe(
          0,
        );
        expect(
          (await client.query(`UPDATE goals SET title = 'Hacked' WHERE user_id = $1`, [bob.me.id])).rowCount,
        ).toBe(0);
        expect(
          (await client.query('DELETE FROM idempotency_keys WHERE user_id = $1', [bob.me.id])).rowCount,
        ).toBe(0);
      });
      await asRuntimeRole(bob.me.id, async (client) => {
        expect(await count(client, 'habits', `name = 'Hacked'`)).toBe(0);
        expect(await count(client, 'habits', 'id = $1', [bobHabit])).toBe(1);
      });
    });

    it("rejects a row written in another user's name", async () => {
      const insertHabit = (client: Client, userId: string) =>
        client.query(
          `INSERT INTO habits (id, user_id, name, icon, kind, xp, started_on)
           VALUES ($1, $2, 'Planted', 'star', 'build', 10, current_date)`,
          [uuidv7(), userId],
        );
      await asRuntimeRole(alice.me.id, async (client) => {
        await expect(insertHabit(client, bob.me.id)).rejects.toMatchObject({ code: '42501' });
      });
      await asRuntimeRole(alice.me.id, async (client) => {
        await expect(
          client.query(
            `INSERT INTO xp_events (id, user_id, day, source_type, source_id, amount)
             VALUES ($1, $2, current_date, 'goal', $1, 200)`,
            [uuidv7(), bob.me.id],
          ),
        ).rejects.toMatchObject({ code: '42501' });
      });
      await asRuntimeRole(null, async (client) => {
        await expect(insertHabit(client, alice.me.id)).rejects.toMatchObject({ code: '42501' });
      });
      // Moving one of her own rows to Bob is a write in his name too.
      await asRuntimeRole(alice.me.id, async (client) => {
        await expect(client.query('UPDATE habits SET user_id = $1', [bob.me.id])).rejects.toMatchObject({
          code: '42501',
        });
      });
    });

    it('rejects a row of one user that points at a row of another', async () => {
      const bobArea = bobHabits.find((habit) => habit.lifeAreaId)!.lifeAreaId;
      const bobHabit = bobHabits[0]!.id;
      // Foreign key checks bypass RLS; the composite keys (user_id, id) are what hold here.
      await asRuntimeRole(alice.me.id, async (client) => {
        await expect(
          client.query(
            `INSERT INTO habits (id, user_id, life_area_id, name, icon, kind, xp, started_on)
             VALUES ($1, $2, $3, 'Cross-linked', 'star', 'build', 10, current_date)`,
            [uuidv7(), alice.me.id, bobArea],
          ),
        ).rejects.toMatchObject({ code: '23503' });
      });
      await asRuntimeRole(alice.me.id, async (client) => {
        await expect(
          client.query(
            `INSERT INTO habit_logs (id, user_id, habit_id, day, status, value)
             VALUES ($1, $2, $3, current_date, 'done', 1)`,
            [uuidv7(), alice.me.id, bobHabit],
          ),
        ).rejects.toMatchObject({ code: '23503' });
      });
    });
  });
});
