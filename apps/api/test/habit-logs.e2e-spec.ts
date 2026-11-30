import { addDays, isoWeekStart } from '@ascend/domain';
import type TestAgent from 'supertest/lib/agent';
import type { TestApp } from './support/app';
import { API, asRuntimeRole, createTestApp, signUp, today } from './support/app';
import { habitClient } from './support/habits';

describe('habit logs', () => {
  let test: TestApp;
  let agent: TestAgent;
  let userId: string;
  const day = today();
  const { create, list, log, xp, keepDayOpen, archiveAll } = habitClient(() => agent);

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

  describe('logs', () => {
    it('build: a check awards the XP and clearing it takes the XP back', async () => {
      const habit = await create({ name: 'Make the bed', kind: 'build', xp: 12 });
      await keepDayOpen();
      const before = await xp();

      const done = await log(habit.id, day, { status: 'done' });
      expect(done).toMatchObject({
        habitId: habit.id,
        day,
        scheduled: true,
        status: 'done',
        value: 1,
        target: 1,
        xpAwarded: 12,
        perfectDay: false,
      });
      expect(done.weekCount).toBeUndefined();
      expect(done.streak).toEqual({ current: 1, best: 1, unit: 'days' });
      expect(done.progress.xp).toBe(before + 12);

      // Stating the same result again changes nothing.
      expect((await log(habit.id, day, { status: 'done' })).progress.xp).toBe(before + 12);

      const cleared = await log(habit.id, day, { status: 'clear' });
      expect(cleared).toMatchObject({ status: 'pending', value: 0, xpAwarded: 0 });
      expect(cleared.streak.current).toBe(0);
      expect(cleared.progress.xp).toBe(before);
      expect(await xp()).toBe(before);

      const invalid = await agent
        .put(`${API}/habits/${habit.id}/logs/${day}`)
        .send({ status: 'slipped' })
        .expect(422);
      expect(invalid.body).toMatchObject({
        code: 'validation_failed',
        fields: { status: ['status_not_allowed'] },
      });
      await agent.put(`${API}/habits/${habit.id}/logs/${day}`).send({ value: 3 }).expect(422);
      await agent.put(`${API}/habits/${habit.id}/logs/${day}`).send({}).expect(422);
      await agent.put(`${API}/habits/${habit.id}/logs/${day}`).send({ status: 'finished' }).expect(422);
    });

    it('quit: held earns XP, a slip earns nothing and resets the streak', async () => {
      const habit = await create({ name: 'No sugar', kind: 'quit' });
      await keepDayOpen();
      const before = await xp();
      const yesterday = addDays(day, -1);

      // Yesterday this was the only habit that existed, so holding it also made that day perfect.
      const heldYesterday = await log(habit.id, yesterday, { status: 'done' });
      expect(heldYesterday).toMatchObject({ status: 'done', xpAwarded: 20, perfectDay: true });
      const held = await log(habit.id, day, { status: 'done' });
      expect(held.streak).toEqual({ current: 2, best: 2, unit: 'days' });
      expect(held.progress.xp).toBe(before + 20 + 25 + 20);

      const slipped = await log(habit.id, day, { status: 'slipped' });
      expect(slipped).toMatchObject({ status: 'slipped', value: 0, xpAwarded: 0 });
      expect(slipped.streak).toEqual({ current: 0, best: 1, unit: 'days' });
      expect(slipped.progress.xp).toBe(before + 20 + 25);

      const cleared = await log(habit.id, day, { status: 'clear' });
      expect(cleared.status).toBe('pending');
      expect(cleared.streak.current).toBe(1);
    });

    it('count: the value decides between pending, partial and done', async () => {
      const habit = await create({ name: 'Water', kind: 'count', target: 8, unit: 'glasses' });
      await keepDayOpen();
      const before = await xp();

      const partial = await log(habit.id, day, { value: 5 });
      expect(partial).toMatchObject({ status: 'partial', value: 5, target: 8, xpAwarded: 0 });
      expect(partial.progress.xp).toBe(before);

      const done = await log(habit.id, day, { value: 8 });
      expect(done).toMatchObject({ status: 'done', value: 8, xpAwarded: 10 });
      expect(done.streak.current).toBe(1);
      expect((await log(habit.id, day, { value: 11 })).progress.xp).toBe(before + 10);

      const back = await log(habit.id, day, { value: 7 });
      expect(back).toMatchObject({ status: 'partial', value: 7, xpAwarded: 0 });
      expect(back.progress.xp).toBe(before);

      expect(await log(habit.id, day, { status: 'done' })).toMatchObject({
        status: 'done',
        value: 8,
        xpAwarded: 10,
      });
      expect(await log(habit.id, day, { value: 0 })).toMatchObject({
        status: 'pending',
        value: 0,
        xpAwarded: 0,
      });
      await agent.put(`${API}/habits/${habit.id}/logs/${day}`).send({ value: -1 }).expect(422);
      await agent.put(`${API}/habits/${habit.id}/logs/${day}`).send({ value: 2.5 }).expect(422);
      await agent.put(`${API}/habits/${habit.id}/logs/${day}`).send({ status: 'slipped' }).expect(422);
    });

    it('timed: minutes against the target, and a new target re-judges today', async () => {
      const habit = await create({ name: 'Meditate', kind: 'timed', target: 20, unit: 'min' });
      await keepDayOpen();
      const before = await xp();
      expect(await log(habit.id, day, { value: 12 })).toMatchObject({
        status: 'partial',
        value: 12,
        xpAwarded: 0,
      });
      expect(await log(habit.id, day, { value: 25 })).toMatchObject({
        status: 'done',
        value: 25,
        xpAwarded: 15,
      });
      expect(await xp()).toBe(before + 15);

      // Raising the target above what was logged today takes the XP back; lowering it returns it.
      await agent.patch(`${API}/habits/${habit.id}`).send({ target: 30 }).expect(200);
      expect(await xp()).toBe(before);
      await agent.patch(`${API}/habits/${habit.id}`).send({ target: 15 }).expect(200);
      expect(await xp()).toBe(before + 15);
    });

    it('weekly: the XP comes once, with the check that reaches the target', async () => {
      const habit = await create({ name: 'Gym', kind: 'weekly', target: 3 });
      const before = await xp();
      // Three writable days inside one ISO week: the current week if today is Wednesday or later, else last week.
      const monday =
        isoWeekStart(day) <= addDays(day, -2) ? isoWeekStart(day) : addDays(isoWeekStart(day), -7);
      const [first, second, third] = [monday, addDays(monday, 1), addDays(monday, 2)] as [
        string,
        string,
        string,
      ];

      const one = await log(habit.id, first, { status: 'done' });
      expect(one).toMatchObject({ status: 'done', value: 1, weekCount: 1, xpAwarded: 0 });
      expect(one.streak).toEqual({ current: 0, best: 0, unit: 'weeks' });
      expect((await log(habit.id, second, { status: 'done' })).weekCount).toBe(2);
      expect(await xp()).toBe(before);

      const reached = await log(habit.id, third, { status: 'done' });
      expect(reached).toMatchObject({ weekCount: 3, xpAwarded: 15 });
      expect(reached.streak).toEqual({ current: 1, best: 1, unit: 'weeks' });
      expect(reached.progress.xp).toBe(before + 15);

      // A fourth check in the same week is welcome and worth nothing more.
      const extra = await log(habit.id, addDays(monday, 3), { status: 'done' });
      expect(extra).toMatchObject({ weekCount: 4, xpAwarded: 15 });
      expect(extra.progress.xp).toBe(before + 15);
      await log(habit.id, addDays(monday, 3), { status: 'clear' });

      const undone = await log(habit.id, second, { status: 'clear' });
      expect(undone).toMatchObject({ status: 'pending', weekCount: 2, xpAwarded: 0 });
      expect(undone.streak.current).toBe(0);
      expect(undone.progress.xp).toBe(before);
      const events = await asRuntimeRole(userId, (client) =>
        client.query(`SELECT 1 FROM xp_events WHERE source_id = $1`, [habit.id]),
      );
      expect(events.rowCount).toBe(0);
    });

    it('accepts from seven days back to tomorrow and nothing else', async () => {
      const habit = await create({ name: 'Window', kind: 'build' });
      await log(habit.id, addDays(day, -7), { status: 'done' });
      await log(habit.id, addDays(day, 1), { status: 'done' });
      for (const outside of [addDays(day, -8), addDays(day, 2), '2020-01-01']) {
        const response = await agent
          .put(`${API}/habits/${habit.id}/logs/${outside}`)
          .send({ status: 'done' })
          .expect(422);
        expect(response.body).toMatchObject({ status: 422, code: 'day_out_of_range' });
      }
      for (const malformed of ['2026-02-30', 'today', '20261130']) {
        const response = await agent
          .put(`${API}/habits/${habit.id}/logs/${malformed}`)
          .send({ status: 'done' })
          .expect(422);
        expect(response.body).toMatchObject({ code: 'validation_failed', fields: { day: ['isDay'] } });
      }
    });

    it('moves the start of the habit back when an earlier day is logged', async () => {
      const habit = await create({ name: 'Retroactive', kind: 'build' });
      const threeDaysAgo = addDays(day, -3);
      for (const offset of [-3, -2, -1]) await log(habit.id, addDays(day, offset), { status: 'done' });
      const result = await log(habit.id, day, { status: 'done' });
      expect(result.streak).toEqual({ current: 4, best: 4, unit: 'days' });
      expect((await list()).find((candidate) => candidate.id === habit.id)!.startedOn).toBe(threeDaysAgo);
    });

    it('marks a day off as not scheduled and keeps it out of the streak', async () => {
      const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
      const habit = await create({
        name: 'Not on this weekday',
        kind: 'build',
        weekdays: [(weekday + 1) % 7],
      });
      const result = await log(habit.id, day, { status: 'done' });
      expect(result).toMatchObject({ scheduled: false, status: 'done', xpAwarded: 10 });
      expect(result.streak.current).toBe(0);
    });

    it('refuses to log an archived habit', async () => {
      const habit = await create({ name: 'Shelved', kind: 'build' });
      await agent.post(`${API}/habits/${habit.id}/archive`).expect(200);
      const response = await agent
        .put(`${API}/habits/${habit.id}/logs/${day}`)
        .send({ status: 'done' })
        .expect(409);
      expect(response.body).toMatchObject({ code: 'habit_archived' });
    });
  });

  describe('perfect day', () => {
    it('awards the bonus when the last scheduled habit is done and takes it back on undo', async () => {
      const build = await create({ name: 'One', kind: 'build' });
      const count = await create({ name: 'Two', kind: 'count', target: 2 });
      // Weekly habits are judged by the week and never hold the day back.
      await create({ name: 'Weekly', kind: 'weekly', target: 2 });
      const before = await xp();

      expect((await log(build.id, day, { status: 'done' })).perfectDay).toBe(false);
      expect((await log(count.id, day, { value: 1 })).perfectDay).toBe(false);
      const perfect = await log(count.id, day, { value: 2 });
      expect(perfect.perfectDay).toBe(true);
      expect(perfect.progress.xp).toBe(before + 10 + 10 + 25);

      const summary = (await agent.get(`${API}/today`).expect(200)).body.summary as Record<string, unknown>;
      expect(summary).toEqual({ scheduled: 2, done: 2, perfectDay: true, dayStreak: 1 });

      const undone = await log(build.id, day, { status: 'clear' });
      expect(undone.perfectDay).toBe(false);
      expect(undone.progress.xp).toBe(before + 10);
      expect((await agent.get(`${API}/today`).expect(200)).body.summary).toEqual({
        scheduled: 2,
        done: 1,
        perfectDay: false,
        dayStreak: 0,
      });
    });

    it('follows the set of active habits: a new habit ends it, archiving that habit restores it', async () => {
      const only = await create({ name: 'Only one', kind: 'build' });
      const before = await xp();
      expect((await log(only.id, day, { status: 'done' })).perfectDay).toBe(true);
      expect(await xp()).toBe(before + 10 + 25);

      const added = await create({ name: 'Added later', kind: 'build' });
      expect(await xp()).toBe(before + 10);
      await agent.post(`${API}/habits/${added.id}/archive`).expect(200);
      expect(await xp()).toBe(before + 10 + 25);
    });

    it('counts consecutive perfect days', async () => {
      const habit = await create({ name: 'Every day', kind: 'build' });
      for (const offset of [-2, -1, 0]) await log(habit.id, addDays(day, offset), { status: 'done' });
      const summary = (await agent.get(`${API}/today`).expect(200)).body.summary as { dayStreak: number };
      expect(summary.dayStreak).toBe(3);

      // Today still open does not break the run of the previous days.
      await log(habit.id, day, { status: 'clear' });
      expect(
        ((await agent.get(`${API}/today`).expect(200)).body.summary as { dayStreak: number }).dayStreak,
      ).toBe(2);
    });
  });
});
