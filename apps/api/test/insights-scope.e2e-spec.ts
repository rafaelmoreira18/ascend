import type { Day } from '@ascend/domain';
import { addDays, dayOf, isoWeekStart } from '@ascend/domain';
import { DAILY_SERIES_SQL } from '../src/modules/insights/sql/daily-series.sql';
import type { Signed, TestApp } from './support/app';
import { API, TIMEZONE, asRuntimeRole, browser, createTestApp, signUp, today } from './support/app';
import { habitClient } from './support/habits';
import { seedAs } from './support/insights';
import type { KnownHistory } from './support/insights-history';
import { seedKnownHistory } from './support/insights-history';

/* eslint-disable @typescript-eslint/no-explicit-any -- the answers are read as plain JSON */

/** The numbers asserted here are worked out by hand from the history in `support/insights-history.ts`. */
describe('insights: weekly habits, time zones and isolation', () => {
  let test: TestApp;
  let user: Signed;
  const day = today();
  const d = (n: number): Day => addDays(day, -n);
  let other: Signed;
  let ids: KnownHistory['ids'];
  const get = async (path: string, who: Signed = user) =>
    (await who.agent.get(`${API}${path}`).expect(200)).body;

  beforeAll(async () => {
    test = await createTestApp();
    ({ user, ids } = await seedKnownHistory(test));
    other = await signUp(test);
  });

  afterAll(async () => {
    await test.close();
  });

  describe('weekly habits', () => {
    it('are judged by ISO weeks: a closed week counts, the open one does not', async () => {
      const member = await signUp(test);
      const client = habitClient(() => member.agent);
      await client.archiveAll();
      const thisWeek = isoWeekStart(day);
      const gym = await seedAs(member.me.id, async (seed) => {
        const id = await seed.habit({
          name: 'Gym',
          kind: 'weekly',
          target: 2,
          startedOn: addDays(thisWeek, -14),
        });
        // Nothing two weeks ago, the target met last week, one check so far this week.
        await seed.log(id, addDays(thisWeek, -7), 'done');
        await seed.log(id, addDays(thisWeek, -6), 'done');
        await seed.log(id, thisWeek, 'done');
        return id;
      });

      const overview = await get('/insights/overview', member);
      expect(overview.habits).toEqual([
        expect.objectContaining({ id: gym, kind: 'weekly', unit: 'weeks', scheduled: 2, done: 1, rate: 0.5 }),
      ]);
      // Weekly habits stay out of the days.
      expect(overview.completion).toMatchObject({ rate: null, scheduled: 0, done: 0 });

      const detail = await get(`/insights/habits/${gym}`, member);
      expect(detail.completion).toEqual({ unit: 'weeks', scheduled: 2, done: 1, rate: 0.5 });
      expect(detail.streak).toEqual({ current: 1, best: 1, unit: 'weeks' });
      expect(detail.streak).toEqual((await client.list())[0]!.streak);
      const states = new Map(detail.history.map((entry: any) => [entry.day, entry.state]));
      expect(states.get(addDays(thisWeek, -7))).toBe('done');
      expect(states.get(addDays(thisWeek, -5))).toBe('off');

      // Meeting the target makes the open week count.
      if (day > thisWeek) {
        await client.log(gym, day, { status: 'done' });
        const after = await get(`/insights/habits/${gym}`, member);
        expect(after.completion).toEqual({ unit: 'weeks', scheduled: 3, done: 2, rate: 0.6667 });
        expect(after.streak).toEqual({ current: 2, best: 2, unit: 'weeks' });
      }
    });
  });

  describe('time zones', () => {
    it("ends every period on the user's own today", async () => {
      // 25 hours apart: at any instant these two people are on different dates.
      const east = await signUp(test);
      const west = await signUp(test);
      await east.agent.patch(`${API}/me`).send({ timezone: 'Pacific/Kiritimati' }).expect(200);
      await west.agent.patch(`${API}/me`).send({ timezone: 'Pacific/Pago_Pago' }).expect(200);
      const now = new Date();
      const eastern = await get('/insights/overview?days=7', east);
      const western = await get('/insights/overview?days=7', west);
      expect(eastern.to).toBe(dayOf(now, 'Pacific/Kiritimati'));
      expect(western.to).toBe(dayOf(now, 'Pacific/Pago_Pago'));
      expect(eastern.to > western.to).toBe(true);
      expect((await get('/insights/heatmap', east)).to).toBe(eastern.to);
    });

    it('stops expecting a habit on the local day it was archived', async () => {
      const member = await signUp(test);
      await habitClient(() => member.agent).archiveAll();
      const id = await seedAs(member.me.id, async (seed) => {
        const habit = await seed.habit({ name: 'Old', kind: 'build', startedOn: d(5) });
        await seed.log(habit, d(5), 'done');
        // 01:00 UTC of d(2) is still the evening of d(3) in São Paulo.
        await seed.archive(habit, { day: d(2), time: '01:00', timezone: 'UTC' });
        return habit;
      });
      expect(id).toBeTruthy();
      const overview = await get('/insights/overview?days=7', member);
      // Expected on d(5) and d(4) only: the local archive day, d(3), and what follows are not misses.
      expect(overview.completion).toMatchObject({ scheduled: 2, done: 1, rate: 0.5 });
    });
  });

  describe('isolation and an empty account', () => {
    it('shows a brand-new account zeros and nulls, not errors', async () => {
      const overview = await get('/insights/overview', other);
      expect(overview.completion).toEqual({
        rate: null,
        scheduled: 0,
        done: 0,
        previousRate: null,
        change: null,
      });
      expect(overview.streak).toEqual({ current: 0, best: 0 });
      expect(overview.xp).toEqual({ total: 0, previous: 0, dailyAverage: 0 });
      expect(overview.series).toHaveLength(30);
      expect(overview.series.every((entry: any) => entry.scheduled === 0 && entry.rate === null)).toBe(true);
      // The two system habits exist, with nothing to be judged by yet.
      expect(overview.habits.map((habit: any) => habit.rate)).toEqual([null, null]);
      expect(overview).toMatchObject({ bestHabitId: null, weakestHabitId: null, bestWeekday: null });

      const wheel = await get('/insights/wheel', other);
      expect(wheel.assessments).toEqual([]);
      expect(wheel.areas).toHaveLength(11);
      expect(wheel.areas.every((area: any) => area.latestScore === null && area.effort.share === 0)).toBe(
        true,
      );
      expect(await get('/insights/goals', other)).toEqual([]);
      expect((await get('/insights/heatmap', other)).totals).toEqual({
        activeDays: 0,
        perfectDays: 0,
        xp: 0,
      });
    });

    it("never shows one user another user's numbers", async () => {
      await other.agent.get(`${API}/insights/habits/${ids.walk}`).expect(404);
      const wheel = await get('/insights/wheel', other);
      expect(wheel.areas.map((area: any) => area.id)).not.toContain(ids.health);
      const heatmap = await get('/insights/heatmap', other);
      expect(heatmap.firstDay).not.toBe(d(40));
    });

    it('is scoped by row level security in the queries themselves', async () => {
      const params = [d(29), day, day, TIMEZONE];
      const total = (rows: Array<{ scheduled: number; xp: number }>) =>
        rows.reduce((sum, row) => sum + row.scheduled + row.xp, 0);
      const mine = await asRuntimeRole(
        user.me.id,
        async (client) => (await client.query(DAILY_SERIES_SQL, params)).rows,
      );
      const theirs = await asRuntimeRole(
        other.me.id,
        async (client) => (await client.query(DAILY_SERIES_SQL, params)).rows,
      );
      const nobody = await asRuntimeRole(
        null,
        async (client) => (await client.query(DAILY_SERIES_SQL, params)).rows,
      );
      expect(total(mine)).toBe(18 + 380);
      expect(total(theirs)).toBe(0);
      expect(total(nobody)).toBe(0);
    });

    it('requires a session', async () => {
      for (const path of ['overview', 'heatmap', 'wheel', 'goals', `habits/${ids.walk}`]) {
        await browser(test.app).get(`${API}/insights/${path}`).expect(401);
      }
    });
  });
});
