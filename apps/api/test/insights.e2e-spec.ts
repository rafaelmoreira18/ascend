import type { Day } from '@ascend/domain';
import { addDays, weekdayOf } from '@ascend/domain';
import type { Signed, TestApp } from './support/app';
import { API, createTestApp, today } from './support/app';
import { habitClient } from './support/habits';
import type { KnownHistory } from './support/insights-history';
import { seedKnownHistory } from './support/insights-history';

/* eslint-disable @typescript-eslint/no-explicit-any -- the answers are read as plain JSON */

/** The numbers asserted here are worked out by hand from the history in `support/insights-history.ts`. */
describe('insights on a known history', () => {
  let test: TestApp;
  let user: Signed;
  const day = today();
  const d = (n: number): Day => addDays(day, -n);
  let ids: KnownHistory['ids'];
  const get = async (path: string, who: Signed = user) =>
    (await who.agent.get(`${API}${path}`).expect(200)).body;

  beforeAll(async () => {
    test = await createTestApp();
    ({ user, ids } = await seedKnownHistory(test));
  });

  afterAll(async () => {
    await test.close();
  });

  describe('GET /insights/overview', () => {
    let overview: any;
    beforeAll(async () => {
      overview = await get('/insights/overview?days=7');
    });

    it('covers the seven days that end today', () => {
      expect(overview).toMatchObject({ days: 7, from: d(6), to: day });
      expect(overview.series.map((entry: any) => entry.day)).toEqual([6, 5, 4, 3, 2, 1, 0].map(d));
    });

    it('counts only settled, scheduled habit-days and compares with the week before', () => {
      // Walk 4 of 6, Water 4 of 5 (one day off, today open), No sugar 3 of 4.
      expect(overview.completion).toEqual({
        rate: 0.7333,
        scheduled: 15,
        done: 11,
        previousRate: 1,
        change: -0.2667,
      });
    });

    it('gives one entry per day: expected, done, rate, XP and the perfect flag', () => {
      expect(overview.series).toEqual([
        { day: d(6), scheduled: 2, done: 2, rate: 1, xp: 45, perfect: true },
        { day: d(5), scheduled: 2, done: 0, rate: 0, xp: 0, perfect: false },
        { day: d(4), scheduled: 2, done: 1, rate: 0.5, xp: 25, perfect: false },
        { day: d(3), scheduled: 3, done: 3, rate: 1, xp: 65, perfect: true },
        // Water is off on this weekday: two habits expected, not three.
        { day: d(2), scheduled: 2, done: 1, rate: 0.5, xp: 40, perfect: false },
        { day: d(1), scheduled: 3, done: 3, rate: 1, xp: 65, perfect: true },
        // Today only what is settled counts: the quit habit held; Walk and Water are still open.
        { day, scheduled: 1, done: 1, rate: 1, xp: 20, perfect: false },
      ]);
    });

    it('adds up XP and perfect days for the period and the one before', () => {
      expect(overview.xp).toEqual({ total: 260, previous: 105, dailyAverage: 37 });
      expect(overview.perfectDays).toEqual({ count: 3, previous: 3 });
      expect(overview.progress).toMatchObject({ xp: 410, level: 1, levelXp: 410, levelSize: 500 });
    });

    it('finds the current and the best run of perfect days', () => {
      // d9..d6 is the best run; d5, d4 and d2 broke it; d1 is perfect and today is still open.
      expect(overview.streak).toEqual({ current: 1, best: 4 });
    });

    it('ranks the habits from the best rate to the weakest', () => {
      expect(
        overview.habits.map((habit: any) => [habit.name, habit.scheduled, habit.done, habit.rate]),
      ).toEqual([
        ['Water', 5, 4, 0.8],
        ['No sugar', 4, 3, 0.75],
        ['Walk', 6, 4, 0.6667],
      ]);
      expect(overview.habits[0]).toMatchObject({
        id: ids.water,
        kind: 'count',
        unit: 'days',
        lifeAreaId: null,
      });
      expect(overview.bestHabitId).toBe(ids.water);
      expect(overview.weakestHabitId).toBe(ids.walk);
    });

    it('profiles the weekdays: each one is one day of this week', () => {
      expect(overview.weekdays.map((entry: any) => entry.weekday)).toEqual([0, 1, 2, 3, 4, 5, 6]);
      for (const entry of overview.series) {
        expect(overview.weekdays[weekdayOf(entry.day)]).toEqual({
          weekday: weekdayOf(entry.day),
          scheduled: entry.scheduled,
          done: entry.done,
          rate: entry.rate,
        });
      }
      const perfectWeekdays = [6, 3, 1, 0].map((n) => weekdayOf(d(n)));
      expect(overview.bestWeekday).toBe(Math.min(...perfectWeekdays));
    });

    it('defaults to 30 days and accepts 90', async () => {
      const month = await get('/insights/overview');
      expect(month).toMatchObject({ days: 30, from: d(29), to: day });
      expect(month.series).toHaveLength(30);
      // Everything this account ever did is inside the month, and nothing before it.
      expect(month.completion).toEqual({
        rate: 0.7778,
        scheduled: 18,
        done: 14,
        previousRate: null,
        change: null,
      });
      expect(month.xp).toEqual({ total: 380, previous: 30, dailyAverage: 13 });
      expect((await get('/insights/overview?days=90')).series).toHaveLength(90);
    });

    it('rejects a period that is not 7, 30 or 90', async () => {
      for (const days of ['15', '0', 'abc', '7.5']) {
        const response = await user.agent.get(`${API}/insights/overview?days=${days}`).expect(422);
        expect(response.body).toMatchObject({ code: 'validation_failed', fields: { days: ['isIn'] } });
      }
      await user.agent.get(`${API}/insights/overview?period=7`).expect(422);
    });
  });

  describe('GET /insights/heatmap', () => {
    it('returns the 365 days ending today, with totals', async () => {
      const heatmap = await get('/insights/heatmap');
      expect(heatmap).toMatchObject({ year: null, from: d(364), to: day, firstDay: d(40) });
      expect(heatmap.days).toHaveLength(365);
      expect(heatmap.days.at(-1).day).toBe(day);
      expect(heatmap.days.find((entry: any) => entry.day === d(3))).toEqual({
        day: d(3),
        scheduled: 3,
        done: 3,
        rate: 1,
        xp: 65,
        perfect: true,
      });
      // A day before anything existed is a row of zeros with no rate, not a missing row.
      expect(heatmap.days[0]).toEqual({
        day: d(364),
        scheduled: 0,
        done: 0,
        rate: null,
        xp: 0,
        perfect: false,
      });
      expect(heatmap.totals).toEqual({ activeDays: 9, perfectDays: 6, xp: 410 });
    });

    it('returns a calendar year cut at today', async () => {
      const year = Number(day.slice(0, 4));
      const heatmap = await get(`/insights/heatmap?year=${year}`);
      expect(heatmap).toMatchObject({ year, from: `${year}-01-01`, to: day });
      expect(heatmap.days[0].day).toBe(`${year}-01-01`);
      expect(heatmap.days.at(-1).day).toBe(day);

      const past = await get(`/insights/heatmap?year=${year - 2}`);
      expect(past.to).toBe(`${year - 2}-12-31`);
      expect(past.days.length).toBeGreaterThanOrEqual(365);
      expect(past.totals).toEqual({ activeDays: 0, perfectDays: 0, xp: 0 });

      expect((await get(`/insights/heatmap?year=${year + 1}`)).days).toEqual([]);
    });

    it('rejects a year out of range', async () => {
      const low = await user.agent.get(`${API}/insights/heatmap?year=1999`).expect(422);
      expect(low.body.fields).toEqual({ year: ['min'] });
      const text = await user.agent.get(`${API}/insights/heatmap?year=soon`).expect(422);
      expect(text.body.fields.year).toContain('isInt');
    });
  });

  describe('GET /insights/wheel', () => {
    let wheel: any;
    const area = (id: string) => wheel.areas.find((entry: any) => entry.id === id);
    beforeAll(async () => {
      wheel = await get('/insights/wheel?days=7');
    });

    it('lists the assessments oldest first with the change of each score', () => {
      expect(wheel.assessments.map((entry: any) => [entry.assessedOn, entry.average])).toEqual([
        [d(40), 4.5],
        [d(2), 6],
      ]);
      expect(wheel.assessments[0].scores).toEqual([
        { areaId: ids.health, score: 3, changeSinceFirst: 0, changeSincePrevious: null },
        { areaId: ids.career, score: 6, changeSinceFirst: 0, changeSincePrevious: null },
      ]);
      expect(wheel.assessments[1].scores).toEqual([
        { areaId: ids.health, score: 6, changeSinceFirst: 3, changeSincePrevious: 3 },
        { areaId: ids.career, score: 5, changeSinceFirst: -1, changeSincePrevious: -1 },
        // Rated for the first time in the second assessment.
        { areaId: ids.leisure, score: 7, changeSinceFirst: 0, changeSincePrevious: null },
      ]);
    });

    it('gives every active area its first and latest score', () => {
      expect(wheel.areas).toHaveLength(11);
      expect(area(ids.health)).toMatchObject({ key: 'health', firstScore: 3, latestScore: 6, change: 3 });
      expect(area(ids.career)).toMatchObject({ firstScore: 6, latestScore: 5, change: -1 });
      expect(area(ids.leisure)).toMatchObject({ firstScore: 7, latestScore: 7, change: 0 });
      expect(wheel.areas.find((entry: any) => entry.key === 'family')).toMatchObject({
        firstScore: null,
        latestScore: null,
        change: null,
      });
    });

    it('counts the effort of the period per area', () => {
      // Walk belongs to health. Water has no area of its own and counts for the area of its goal.
      expect(area(ids.health).effort).toEqual({ habitCompletions: 4, tasksDone: 0, share: 0.4444 });
      expect(area(ids.career).effort).toEqual({ habitCompletions: 4, tasksDone: 1, share: 0.5556 });
      expect(area(ids.leisure).effort).toEqual({ habitCompletions: 0, tasksDone: 0, share: 0 });
    });

    it('follows the period', async () => {
      const month = await get('/insights/wheel');
      expect(month).toMatchObject({ days: 30, from: d(29), to: day });
      const career = month.areas.find((entry: any) => entry.id === ids.career);
      expect(career.effort).toMatchObject({ habitCompletions: 4, tasksDone: 2 });
      expect(month.areas.find((entry: any) => entry.id === ids.health).effort.habitCompletions).toBe(7);
    });
  });

  describe('GET /insights/goals', () => {
    let goals: any[];
    const goal = (title: string) => goals.find((entry) => entry.title === title);
    beforeAll(async () => {
      goals = await get('/insights/goals');
    });

    it('lists the active goals in their order', () => {
      expect(goals.map((entry) => entry.title)).toEqual(['Change jobs', 'Someday', 'Overdue', 'Slow']);
    });

    it('measures progress against the time elapsed', () => {
      expect(goal('Change jobs')).toEqual({
        id: ids.goal,
        title: 'Change jobs',
        lifeAreaId: ids.career,
        // 23:30 in São Paulo is that same local day, although the instant is already tomorrow in UTC.
        startedOn: d(20),
        targetDate: addDays(day, 20),
        tasksTotal: 4,
        tasksDone: 2,
        tasksDoneRecently: 2,
        progress: 0.5,
        elapsed: 0.5,
        daysLeft: 20,
        pace: 'on_track',
        projectedOn: addDays(day, 20),
        habitsLinked: 1,
        // Water over its whole life: four days done out of five expected.
        habitRate: 0.8,
      });
    });

    it('names the pace of each situation', () => {
      expect(goal('Someday')).toMatchObject({
        pace: 'unplanned',
        progress: 0,
        elapsed: null,
        daysLeft: null,
        projectedOn: null,
        habitsLinked: 0,
        habitRate: null,
      });
      expect(goal('Overdue')).toMatchObject({ pace: 'overdue', progress: 0.3333, elapsed: 1, daysLeft: -1 });
      expect(goal('Overdue').projectedOn).toBe(addDays(d(10), 30));
      expect(goal('Slow')).toMatchObject({ pace: 'behind', progress: 0.25, elapsed: 0.75, daysLeft: 10 });
    });
  });

  describe('GET /insights/habits/{id}', () => {
    const habits = habitClient(() => user.agent);

    it('draws the history of a count habit and adds up its values', async () => {
      const detail = await get(`/insights/habits/${ids.water}?days=7`);
      expect(detail.habit).toMatchObject({ id: ids.water, name: 'Water', kind: 'count', target: 8 });
      expect(detail).toMatchObject({ days: 7, from: d(6), to: day });
      expect(detail.history).toEqual([
        { day: d(6), state: 'done', value: 8 },
        { day: d(5), state: 'partial', value: 5 },
        { day: d(4), state: 'done', value: 10 },
        { day: d(3), state: 'done', value: 8 },
        { day: d(2), state: 'off', value: 0 },
        { day: d(1), state: 'done', value: 9 },
        { day, state: 'partial', value: 4 },
      ]);
      expect(detail.completion).toEqual({ unit: 'days', scheduled: 5, done: 4, rate: 0.8 });
      expect(detail.values).toEqual({ total: 44, daysLogged: 6, average: 7.3, best: 10 });
      expect(detail.streak).toEqual({ current: 3, best: 3, unit: 'days' });
    });

    it('profiles a habit by weekday, leaving days off and the open day without a rate', async () => {
      const detail = await get(`/insights/habits/${ids.water}?days=7`);
      const expected = new Map<number, { scheduled: number; done: number; rate: number | null }>();
      for (const [n, done] of [
        [6, 1],
        [5, 0],
        [4, 1],
        [3, 1],
        [1, 1],
      ] as const) {
        expected.set(weekdayOf(d(n)), { scheduled: 1, done, rate: done });
      }
      for (const entry of detail.weekdays) {
        expect(entry).toEqual({
          weekday: entry.weekday,
          ...(expected.get(entry.weekday) ?? { scheduled: 0, done: 0, rate: null }),
        });
      }
    });

    it('shows the days before the habit started, a slip, and no values for a quit habit', async () => {
      const detail = await get(`/insights/habits/${ids.sugar}?days=7`);
      expect(detail.history.map((entry: any) => entry.state)).toEqual([
        'before',
        'before',
        'before',
        'done',
        'slipped',
        'done',
        'done',
      ]);
      expect(detail.values).toBeNull();
      expect(detail.completion).toEqual({ unit: 'days', scheduled: 4, done: 3, rate: 0.75 });
      expect(detail.streak).toEqual({ current: 2, best: 2, unit: 'days' });
    });

    it('keeps today pending and misses in the past', async () => {
      const detail = await get(`/insights/habits/${ids.walk}`);
      expect(detail.history).toHaveLength(30);
      expect(detail.history.slice(-10).map((entry: any) => entry.state)).toEqual([
        'done',
        'done',
        'done',
        'done',
        'missed',
        'missed',
        'done',
        'done',
        'done',
        'pending',
      ]);
      expect(detail.history[0]).toEqual({ day: d(29), state: 'before', value: 0 });
      expect(detail.streak).toEqual({ current: 3, best: 4, unit: 'days' });
    });

    it('computes in SQL the same streaks the domain rules give', async () => {
      for (const habit of await habits.list()) {
        const detail = await get(`/insights/habits/${habit.id}`);
        expect([habit.name, detail.streak]).toEqual([habit.name, habit.streak]);
      }
    });

    it('answers 404 for an unknown habit and for an id that is not one', async () => {
      await user.agent.get(`${API}/insights/habits/01900000-0000-7000-8000-000000000000`).expect(404);
      await user.agent.get(`${API}/insights/habits/nope`).expect(404);
      await user.agent.get(`${API}/insights/habits/${ids.walk}?days=1`).expect(422);
    });
  });
});
