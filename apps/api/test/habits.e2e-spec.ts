import { addDays, dayOf, eachDay } from '@ascend/domain';
import type TestAgent from 'supertest/lib/agent';
import { HabitsSql } from '../src/modules/habits/habits.sql';
import type { TestApp } from './support/app';
import { API, asRuntimeRole, createTestApp, signUp, today } from './support/app';
import type { Habit } from './support/habits';
import { habitClient } from './support/habits';

describe('habits', () => {
  let test: TestApp;
  let agent: TestAgent;
  let userId: string;
  const day = today();
  const { create, list, log, archiveAll } = habitClient(() => agent);

  beforeAll(async () => {
    test = await createTestApp();
  });

  afterAll(async () => {
    await test.close();
  });

  /** A member with an empty day: each test decides which habits exist. */
  beforeEach(async () => {
    const signed = await signUp(test);
    agent = signed.agent;
    userId = signed.me.id;
    await archiveAll();
  });

  describe('CRUD', () => {
    it('creates a habit with the defaults of its kind', async () => {
      const habit = await create({ name: '  Stretch  ', kind: 'build' });
      expect(habit).toMatchObject({
        name: 'Stretch',
        detail: '',
        icon: 'star',
        kind: 'build',
        target: 1,
        unit: null,
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        lifeAreaId: null,
        goalId: null,
        xp: 10,
        systemKey: null,
        startedOn: day,
        archivedAt: null,
        streak: { current: 0, best: 0, unit: 'days' },
      });
      expect(habit.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    });

    it('applies the XP and target defaults of each kind', async () => {
      const kinds = [
        { kind: 'build', target: 1, xp: 10, unit: 'days' },
        { kind: 'quit', target: 1, xp: 20, unit: 'days' },
        { kind: 'count', target: 1, xp: 10, unit: 'days' },
        { kind: 'timed', target: 10, xp: 15, unit: 'days' },
        { kind: 'weekly', target: 3, xp: 15, unit: 'weeks' },
      ];
      for (const expected of kinds) {
        const habit = await create({ name: `A ${expected.kind} habit`, kind: expected.kind });
        expect(habit).toMatchObject({ kind: expected.kind, target: expected.target, xp: expected.xp });
        expect(habit.streak.unit).toBe(expected.unit);
      }
      // Build and quit are a single check: a target sent for them is ignored.
      expect((await create({ name: 'Checked', kind: 'build', target: 5 })).target).toBe(1);
    });

    it('accepts every field and links to a life area of the user', async () => {
      const area = await asRuntimeRole(
        userId,
        async (client) =>
          (await client.query(`SELECT id FROM life_areas WHERE key = 'health'`)).rows[0].id as string,
      );
      const habit = await create({
        name: 'Drink water',
        detail: 'Eight glasses',
        icon: 'droplet',
        kind: 'count',
        target: 8,
        unit: 'glasses',
        weekdays: [5, 1, 3, 1],
        lifeAreaId: area,
        xp: 25,
      });
      expect(habit).toMatchObject({
        detail: 'Eight glasses',
        target: 8,
        unit: 'glasses',
        weekdays: [1, 3, 5],
        lifeAreaId: area,
        xp: 25,
      });
    });

    it('lists habits in position order and hides archived ones by default', async () => {
      const first = await create({ name: 'First', kind: 'build' });
      const second = await create({ name: 'Second', kind: 'quit' });
      expect((await list()).map((habit) => habit.name)).toEqual(['First', 'Second']);

      const archived = (await agent.post(`${API}/habits/${first.id}/archive`).expect(200)).body as Habit;
      expect(archived.archivedAt).not.toBeNull();
      expect((await list()).map((habit) => habit.id)).toEqual([second.id]);
      expect((await list('?includeArchived=true')).map((habit) => habit.name)).toEqual([
        'Morning session',
        'Learn',
        'First',
        'Second',
      ]);

      const restored = (await agent.post(`${API}/habits/${first.id}/restore`).expect(200)).body as Habit;
      expect(restored.archivedAt).toBeNull();
      expect((await list()).map((habit) => habit.name)).toEqual(['First', 'Second']);
      await agent.get(`${API}/habits?includeArchived=maybe`).expect(422);
    });

    it('updates a habit partially and clears nullable fields with null', async () => {
      const habit = await create({
        name: 'Read',
        kind: 'count',
        target: 20,
        unit: 'pages',
        detail: 'A good book',
      });
      const renamed = (
        await agent.patch(`${API}/habits/${habit.id}`).send({ name: 'Read more', target: 30 }).expect(200)
      ).body as Habit;
      expect(renamed).toMatchObject({
        name: 'Read more',
        target: 30,
        unit: 'pages',
        detail: 'A good book',
        kind: 'count',
      });
      const cleared = (
        await agent
          .patch(`${API}/habits/${habit.id}`)
          .send({ unit: null, weekdays: [1, 2] })
          .expect(200)
      ).body as Habit;
      expect(cleared).toMatchObject({ unit: null, weekdays: [1, 2], name: 'Read more' });
    });

    it('does not let the kind change', async () => {
      const habit = await create({ name: 'Fixed kind', kind: 'build' });
      const response = await agent.patch(`${API}/habits/${habit.id}`).send({ kind: 'quit' }).expect(409);
      expect(response.body).toMatchObject({ code: 'habit_kind_locked' });
      await agent
        .patch(`${API}/habits/${habit.id}`)
        .send({ kind: 'build', name: 'Same kind is fine' })
        .expect(200);
    });

    it('keeps the XP of a system habit as the product set it', async () => {
      const morning = (await list('?includeArchived=true')).find((habit) => habit.systemKey === 'morning')!;
      expect(morning).toMatchObject({ kind: 'build', xp: 0 });
      const response = await agent.patch(`${API}/habits/${morning.id}`).send({ xp: 50 }).expect(409);
      expect(response.body).toMatchObject({ code: 'habit_system_locked' });
      await agent.patch(`${API}/habits/${morning.id}`).send({ name: 'Morning ritual' }).expect(200);
    });

    it('rejects invalid input, naming each field', async () => {
      const response = await agent
        .post(`${API}/habits`)
        .send({
          name: '',
          icon: 'Not An Icon',
          kind: 'daily',
          target: 0,
          weekdays: [7],
          xp: 1000,
          color: 'red',
        })
        .expect(422);
      expect(response.headers['content-type']).toMatch(/application\/problem\+json/);
      expect(response.body).toMatchObject({
        type: 'urn:ascend:problem:validation_failed',
        status: 422,
        code: 'validation_failed',
      });
      expect(Object.keys(response.body.fields as object).sort()).toEqual([
        'color',
        'icon',
        'kind',
        'name',
        'target',
        'weekdays',
        'xp',
      ]);
      expect(response.body.fields.color).toEqual(['whitelistValidation']);

      const tooMany = await agent
        .post(`${API}/habits`)
        .send({ name: 'Gym', icon: 'star', kind: 'weekly', target: 8 })
        .expect(422);
      expect(tooMany.body).toMatchObject({ code: 'validation_failed', fields: { target: ['outOfRange'] } });
      const missing = await agent.post(`${API}/habits`).send({}).expect(422);
      expect(Object.keys(missing.body.fields as object).sort()).toEqual(['icon', 'kind', 'name']);
    });

    it('rejects a goal or life area that does not exist', async () => {
      const ghost = '01890000-0000-7000-8000-000000000000';
      const goal = await agent
        .post(`${API}/habits`)
        .send({ name: 'Linked', icon: 'star', kind: 'build', goalId: ghost })
        .expect(422);
      expect(goal.body).toMatchObject({ code: 'validation_failed', fields: { goalId: ['notFound'] } });
      const area = await agent
        .post(`${API}/habits`)
        .send({ name: 'Linked', icon: 'star', kind: 'build', lifeAreaId: ghost })
        .expect(422);
      expect(area.body).toMatchObject({ fields: { lifeAreaId: ['notFound'] } });
    });

    it('answers 404 for a habit that does not exist', async () => {
      for (const id of ['01890000-0000-7000-8000-000000000000', 'not-a-uuid']) {
        const response = await agent.patch(`${API}/habits/${id}`).send({ name: 'Nobody' }).expect(404);
        expect(response.body).toMatchObject({ code: 'not_found' });
        await agent.post(`${API}/habits/${id}/archive`).expect(404);
        await agent.put(`${API}/habits/${id}/logs/${day}`).send({ status: 'done' }).expect(404);
      }
    });
  });

  describe('recent days', () => {
    const d = (n: number) => addDays(day, -n);
    const statuses = (habit: Habit) =>
      Object.fromEntries(habit.recentDays.map((entry) => [entry.day, entry.status]));
    const find = async (id: string) => (await list()).find((habit) => habit.id === id)!;

    it('gives a new habit fourteen days ending today, oldest first, only today expected', async () => {
      const habit = await create({ name: 'Stretch', kind: 'build' });
      expect(habit.recentDays.map((entry) => entry.day)).toEqual(eachDay(d(13), day));
      expect(habit.recentDays.at(-1)).toEqual({ day, status: 'pending', scheduled: true });
      // Before the habit started nothing was expected.
      expect(habit.recentDays.slice(0, -1).every((entry) => !entry.scheduled)).toBe(true);
      expect(habit.recentDays.every((entry) => entry.status === 'pending')).toBe(true);
    });

    it('shows what was logged for build, count, timed and weekly habits', async () => {
      const build = await create({ name: 'Walk', kind: 'build' });
      const count = await create({ name: 'Water', kind: 'count', target: 8 });
      const timed = await create({ name: 'Read', kind: 'timed', target: 20 });
      const weekly = await create({ name: 'Gym', kind: 'weekly', target: 2 });
      await log(build.id, d(2), { status: 'done' });
      await log(count.id, d(3), { value: 8 });
      await log(count.id, d(1), { value: 5 });
      await log(timed.id, d(1), { value: 25 });
      await log(timed.id, day, { value: 5 });
      await log(weekly.id, d(1), { status: 'done' });

      expect(statuses(await find(build.id))).toMatchObject({
        [d(2)]: 'done',
        [d(1)]: 'pending',
        [day]: 'pending',
      });
      expect(statuses(await find(count.id))).toMatchObject({
        [d(3)]: 'done',
        [d(2)]: 'pending',
        [d(1)]: 'partial',
      });
      expect(statuses(await find(timed.id))).toMatchObject({ [d(1)]: 'done', [day]: 'partial' });
      expect(statuses(await find(weekly.id))).toMatchObject({ [d(1)]: 'done', [day]: 'pending' });
      // A log before the start moved the start back: those days are expected now.
      const walk = await find(build.id);
      expect(walk.recentDays.filter((entry) => entry.scheduled).map((entry) => entry.day)).toEqual(
        eachDay(d(2), day),
      );
    });

    it('quit: a day that ended without an answer was held, as in the streak; today stays open', async () => {
      const quit = await create({ name: 'No sugar', kind: 'quit' });
      await log(quit.id, d(5), { status: 'done' });
      await log(quit.id, d(3), { status: 'slipped' });
      const habit = await find(quit.id);
      expect(statuses(habit)).toMatchObject({
        [d(6)]: 'pending', // before the start
        [d(5)]: 'done',
        [d(4)]: 'done', // nobody answered: held
        [d(3)]: 'slipped',
        [d(2)]: 'done',
        [d(1)]: 'done',
        [day]: 'pending',
      });
      expect(habit.streak.current).toBe(2);
    });

    it('marks the days off of a habit as not expected', async () => {
      const weekday = new Date(`${d(1)}T12:00:00Z`).getUTCDay();
      const habit = await create({
        name: 'Almost daily',
        kind: 'build',
        weekdays: [0, 1, 2, 3, 4, 5, 6].filter((w) => w !== weekday),
      });
      await log(habit.id, d(3), { status: 'done' });
      const byDay = new Map((await find(habit.id)).recentDays.map((entry) => [entry.day, entry]));
      expect(byDay.get(d(1))).toEqual({ day: d(1), status: 'pending', scheduled: false });
      expect(byDay.get(d(2))!.scheduled).toBe(true);
    });

    it('is the same in every answer that carries a habit, and ends on today in the time zone of the user', async () => {
      const created = await create({ name: 'Walk', kind: 'build' });
      await log(created.id, d(1), { status: 'done' });
      const listed = await find(created.id);
      const view = (await agent.get(`${API}/today`).expect(200)).body as { habits: Habit[] };
      expect(view.habits.find((habit) => habit.id === created.id)!.recentDays).toEqual(listed.recentDays);
      const patched = (
        await agent.patch(`${API}/habits/${created.id}`).send({ name: 'Walk more' }).expect(200)
      ).body as Habit;
      expect(patched.recentDays).toEqual(listed.recentDays);

      // Kiritimati is 17 hours ahead of São Paulo: for most of the day it is already tomorrow there.
      await agent.patch(`${API}/me`).send({ timezone: 'Pacific/Kiritimati' }).expect(200);
      const there = dayOf(new Date(), 'Pacific/Kiritimati');
      const moved = await find(created.id);
      expect(moved.recentDays.map((entry) => entry.day)).toEqual(eachDay(addDays(there, -13), there));
    });

    it('reads the logs of every habit in one query', async () => {
      for (const name of ['One', 'Two', 'Three', 'Four']) await create({ name, kind: 'build' });
      const logs = jest.spyOn(test.app.get(HabitsSql), 'logs');
      try {
        expect(await list()).toHaveLength(4);
        expect(logs).toHaveBeenCalledTimes(1);
        logs.mockClear();
        await agent.get(`${API}/today`).expect(200);
        expect(logs).toHaveBeenCalledTimes(1);
      } finally {
        logs.mockRestore();
      }
    });
  });

  describe('templates', () => {
    it('serves the catalog with i18n keys', async () => {
      const templates = (await agent.get(`${API}/habit-templates`).expect(200)).body as Array<
        Record<string, unknown>
      >;
      expect(templates.length).toBeGreaterThanOrEqual(20);
      expect(templates.length).toBeLessThanOrEqual(30);
      expect(templates[0]).toEqual({
        key: 'drinkWater',
        kind: 'count',
        nameKey: 'habitTemplates.drinkWater.name',
        detailKey: 'habitTemplates.drinkWater.detail',
        icon: 'droplet',
        target: 8,
        unit: 'glasses',
        areaKey: 'health',
        xp: 10,
      });
      expect(new Set(templates.map((template) => template.kind)).size).toBe(5);
      expect(new Set(templates.map((template) => template.areaKey)).size).toBe(11);
    });
  });
});
