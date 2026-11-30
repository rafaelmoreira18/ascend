import { addDays, daysBetween, eachDay, isScheduledOn, progressFor } from '@ascend/domain';
import type { Signed, TestApp } from './support/app';
import {
  API,
  TIMEZONE,
  asRuntimeRole,
  browser,
  createTestApp,
  signUp,
  startDemo,
  today,
} from './support/app';

interface TodayHabit {
  id: string;
  name: string;
  kind: string;
  target: number;
  xp: number;
  weekdays: number[];
  startedOn: string;
  systemKey: string | null;
  position: number;
  goalId: string | null;
  lifeAreaId: string | null;
  streak: { current: number; best: number; unit: string };
  recentDays: Array<{ day: string; status: string; scheduled: boolean }>;
  today: {
    habitId: string;
    day: string;
    scheduled: boolean;
    status: string;
    value: number;
    target: number;
    weekCount?: number;
    xpAwarded: number;
  };
}

interface Today {
  day: string;
  progress: {
    xp: number;
    level: number;
    title: string;
    levelXp: number;
    levelSize: number;
    fraction: number;
  };
  habits: TodayHabit[];
  tasks: Array<{
    id: string;
    goalId: string;
    goalTitle: string;
    title: string;
    dueOn: string | null;
    overdue: boolean;
    doneAt: string | null;
  }>;
  morning: { completed: boolean };
  summary: { scheduled: number; done: number; perfectDay: boolean; dayStreak: number };
}

describe('today and the demo account', () => {
  let test: TestApp;
  let demo: Signed;
  let view: Today;
  const day = today();

  beforeAll(async () => {
    test = await createTestApp();
    demo = await startDemo(test);
    view = (await demo.agent.get(`${API}/today?day=${day}`).expect(200)).body as Today;
  });

  afterAll(async () => {
    await test.close();
  });

  describe('GET /today', () => {
    it('returns the whole first screen in one request', () => {
      expect(Object.keys(view).sort()).toEqual(['day', 'habits', 'morning', 'progress', 'summary', 'tasks']);
      expect(view.day).toBe(day);
      expect(view.progress).toEqual(demo.me.progress);
      expect(view.progress).toEqual(progressFor(view.progress.xp));
      expect(view.morning).toEqual({ completed: false });
    });

    it('defaults to today in the time zone of the user', async () => {
      const response = await demo.agent.get(`${API}/today`).expect(200);
      expect(response.body).toEqual(view);
    });

    it('lists the active habits in position order, each with its day', () => {
      expect(view.habits.map((habit) => habit.position)).toEqual(view.habits.map((_, index) => index));
      expect(view.habits.map((habit) => habit.name)).toEqual([
        'Morning session',
        'Drink water',
        'Move for 30 minutes',
        'Read',
        'Meditate',
        'No added sugar',
        'Deep work',
        'Track spending',
        'Strength training',
        'Learn',
      ]);
      expect(new Set(view.habits.map((habit) => habit.kind))).toEqual(
        new Set(['build', 'quit', 'count', 'timed', 'weekly']),
      );
      for (const habit of view.habits) {
        expect(habit.today).toMatchObject({ habitId: habit.id, day, target: habit.target });
        expect(habit.today.scheduled).toBe(
          isScheduledOn({ weekdays: habit.weekdays, startedOn: habit.startedOn }, day),
        );
        expect(Object.keys(habit.today)).not.toEqual(
          expect.arrayContaining(['progress', 'perfectDay', 'streak']),
        );
        expect('weekCount' in habit.today).toBe(habit.kind === 'weekly');
      }
      const water = view.habits.find((habit) => habit.name === 'Drink water')!;
      expect(water.today).toMatchObject({ status: 'partial', value: 3, target: 8, xpAwarded: 0 });
      const meditate = view.habits.find((habit) => habit.name === 'Meditate')!;
      expect(meditate.today).toMatchObject({ status: 'done', value: 10, xpAwarded: 15 });
    });

    it('gives each habit its last fourteen days, agreeing with the day on screen', () => {
      for (const habit of view.habits) {
        expect(habit.recentDays.map((entry) => entry.day)).toEqual(eachDay(addDays(day, -13), day));
        expect(habit.recentDays.at(-1)).toEqual({
          day,
          status: habit.today.status,
          scheduled: habit.today.scheduled,
        });
        for (const entry of habit.recentDays) {
          expect(entry.scheduled).toBe(
            isScheduledOn({ weekdays: habit.weekdays, startedOn: habit.startedOn }, entry.day),
          );
        }
      }
      // The demo is not an empty strip: its daily habits have history in the window.
      const water = view.habits.find((habit) => habit.name === 'Drink water')!;
      expect(water.recentDays.some((entry) => entry.status === 'done')).toBe(true);
    });

    it('summarises the day, leaving weekly habits out of the ring', () => {
      const counted = view.habits.filter((habit) => habit.kind !== 'weekly' && habit.today.scheduled);
      expect(view.summary.scheduled).toBe(counted.length);
      expect(view.summary.done).toBe(counted.filter((habit) => habit.today.status === 'done').length);
      expect(view.summary.done).toBe(1);
      expect(view.summary.perfectDay).toBe(false);
    });

    it('arrives in the middle of a streak of perfect days', async () => {
      expect(view.summary.dayStreak).toBeGreaterThanOrEqual(4);
      const yesterday = (await demo.agent.get(`${API}/today?day=${addDays(day, -1)}`).expect(200))
        .body as Today;
      expect(yesterday.summary.perfectDay).toBe(true);
      expect(yesterday.summary.done).toBe(yesterday.summary.scheduled);
      expect(yesterday.morning).toEqual({ completed: true });
      const quit = view.habits.find((habit) => habit.kind === 'quit')!;
      expect(quit.streak.current).toBeGreaterThanOrEqual(13);
    });

    it('shows the tasks due today and the overdue one, with their goal', () => {
      expect(view.tasks).toHaveLength(4);
      expect(view.tasks.filter((task) => task.overdue).map((task) => task.title)).toEqual([
        'Book a check-up with the doctor',
      ]);
      expect(view.tasks.filter((task) => task.dueOn === day)).toHaveLength(3);
      expect(view.tasks[0]).toMatchObject({
        overdue: true,
        dueOn: addDays(day, -3),
        doneAt: null,
        goalTitle: 'Run a 10K',
      });
      expect(new Set(view.tasks.map((task) => task.goalId)).size).toBe(3);
    });

    it('reflects a habit logged a moment ago', async () => {
      const fresh = await startDemo(test);
      const before = (await fresh.agent.get(`${API}/today`).expect(200)).body as Today;
      const habit = before.habits.find((candidate) => candidate.name === 'Track spending')!;
      const logged = (
        await fresh.agent.put(`${API}/habits/${habit.id}/logs/${day}`).send({ status: 'done' }).expect(200)
      ).body as {
        progress: Today['progress'];
        streak: TodayHabit['streak'];
      };
      const after = (await fresh.agent.get(`${API}/today`).expect(200)).body as Today;
      expect(after.progress.xp).toBe(before.progress.xp + 10);
      expect(after.progress).toEqual(logged.progress);
      expect(after.summary.done).toBe(before.summary.done + 1);
      const updated = after.habits.find((candidate) => candidate.id === habit.id)!;
      expect(updated.today).toMatchObject({ status: 'done', xpAwarded: 10 });
      expect(updated.streak).toEqual(logged.streak);
      expect(updated.streak.current).toBe(habit.streak.current + 1);
    });

    it('accepts the same window of days as the logs', async () => {
      await demo.agent.get(`${API}/today?day=${addDays(day, -7)}`).expect(200);
      await demo.agent.get(`${API}/today?day=${addDays(day, 1)}`).expect(200);
      const outside = await demo.agent.get(`${API}/today?day=${addDays(day, -8)}`).expect(422);
      expect(outside.body).toMatchObject({ code: 'day_out_of_range' });
      const malformed = await demo.agent.get(`${API}/today?day=30-11-2026`).expect(422);
      expect(malformed.body).toMatchObject({ code: 'validation_failed', fields: { day: ['isDay'] } });
      await browser(test.app).get(`${API}/today`).expect(401);
    });

    it('is an honest empty day for a new member', async () => {
      const member = await signUp(test);
      const empty = (await member.agent.get(`${API}/today`).expect(200)).body as Today;
      expect(empty.habits.map((habit) => habit.systemKey)).toEqual(['morning', 'learn']);
      expect(empty.tasks).toEqual([]);
      expect(empty.summary).toEqual({ scheduled: 2, done: 0, perfectDay: false, dayStreak: 0 });
      expect(empty.progress).toMatchObject({ xp: 0, level: 1 });
    });
  });

  describe('demo seed', () => {
    it('takes well under two seconds', async () => {
      const started = Date.now();
      await startDemo(test);
      expect(Date.now() - started).toBeLessThan(1000);
    });

    it('covers 90 days ending today', async () => {
      const { first, last } = await asRuntimeRole(demo.me.id, async (client) => {
        return (await client.query('SELECT min(day) AS first, max(day) AS last FROM habit_logs')).rows[0] as {
          first: string;
          last: string;
        };
      });
      expect(last).toBe(day);
      expect(daysBetween(first, last)).toBe(89);
      expect(view.habits.map((habit) => daysBetween(habit.startedOn, day)).sort((a, b) => b - a)[0]).toBe(89);
    });

    it('has goals in four areas, three wheel assessments and morning sessions on about 60% of the days', async () => {
      const facts = await asRuntimeRole(demo.me.id, async (client) => {
        const one = async (sql: string) => (await client.query(sql)).rows[0];
        return {
          goals: await one(`SELECT count(*)::int AS total, count(DISTINCT life_area_id)::int AS areas,
                                   bool_and(length(result) > 20 AND length(purpose) > 20) AS described FROM goals`),
          tasks: await one(`SELECT count(*)::int AS total, count(done_at)::int AS done FROM goal_tasks`),
          wheel: await one(
            `SELECT count(*)::int AS total, (max(assessed_on) - min(assessed_on)) AS span FROM wheel_assessments`,
          ),
          scores: await one(`SELECT count(*)::int AS total FROM wheel_scores`),
          change:
            await one(`SELECT sum(s.score) FILTER (WHERE w.assessed_on = (SELECT max(assessed_on) FROM wheel_assessments))
                                  - sum(s.score) FILTER (WHERE w.assessed_on = (SELECT min(assessed_on) FROM wheel_assessments)) AS gain
                             FROM wheel_scores s JOIN wheel_assessments w ON w.id = s.assessment_id`),
          morning: await one(`SELECT count(*)::int AS total, count(completed_at)::int AS completed,
                                     bool_and(cardinality(gratitudes) = 3 AND cardinality(outcomes) = 3) AS filled
                              FROM morning_sessions`),
          habits: await one(
            `SELECT count(*)::int AS total, count(goal_id)::int AS linked, count(DISTINCT life_area_id)::int AS areas FROM habits`,
          ),
        };
      });
      expect(facts.goals).toEqual({ total: 4, areas: 4, described: true });
      expect(facts.tasks.total).toBeGreaterThanOrEqual(20);
      expect(facts.tasks.done).toBeGreaterThanOrEqual(8);
      expect(facts.wheel).toEqual({ total: 3, span: 61 });
      expect(facts.scores.total).toBe(33);
      expect(Number(facts.change.gain)).toBeGreaterThan(5);
      expect(facts.morning.completed).toBe(facts.morning.total);
      expect(facts.morning.filled).toBe(true);
      expect(facts.morning.total / 89).toBeGreaterThan(0.45);
      expect(facts.morning.total / 89).toBeLessThan(0.75);
      expect(facts.habits).toEqual({ total: 10, linked: 5, areas: 5 });
    });

    it('shows imperfect history that improves', async () => {
      const halves = await asRuntimeRole(demo.me.id, async (client) => {
        const result = await client.query(
          `SELECT (day >= $1::date - 44) AS recent, count(*) FILTER (WHERE status = 'done')::int AS done,
                  count(*) FILTER (WHERE status <> 'done')::int AS missed
           FROM habit_logs WHERE day < $1::date GROUP BY 1 ORDER BY 1`,
          [day],
        );
        return result.rows as Array<{ recent: boolean; done: number; missed: number }>;
      });
      const [early, recent] = halves as [(typeof halves)[number], (typeof halves)[number]];
      expect(early.missed).toBeGreaterThan(10);
      expect(recent.done).toBeGreaterThan(early.done * 1.2);
    });

    it('has a ledger that matches the history exactly', async () => {
      const ledger = await asRuntimeRole(demo.me.id, async (client) => {
        const one = async (sql: string) => (await client.query(sql)).rows[0];
        return {
          total: await one(`SELECT sum(amount)::int AS xp FROM xp_events`),
          // Every done day of a daily habit that is worth XP has its award, and no award lacks its day.
          habitGaps: await one(
            `SELECT count(*)::int AS gaps FROM (
               SELECT l.habit_id, l.day FROM habit_logs l JOIN habits h ON h.id = l.habit_id
               WHERE l.status = 'done' AND h.kind <> 'weekly' AND h.xp > 0
               EXCEPT
               SELECT source_id, day FROM xp_events WHERE source_type = 'habit'
             ) missing`,
          ),
          habitExtras: await one(
            `SELECT count(*)::int AS extras FROM xp_events e JOIN habits h ON h.id = e.source_id
             WHERE e.source_type = 'habit' AND h.kind <> 'weekly'
               AND NOT EXISTS (SELECT 1 FROM habit_logs l WHERE l.habit_id = h.id AND l.day = e.day AND l.status = 'done')`,
          ),
          weekly: await one(
            `SELECT count(*)::int AS awards,
                    (SELECT count(*)::int FROM (
                       SELECT date_trunc('week', l.day) FROM habit_logs l JOIN habits h ON h.id = l.habit_id
                       WHERE h.kind = 'weekly' AND l.status = 'done'
                       GROUP BY 1, h.target HAVING count(*) >= h.target) weeks) AS weeks_met
             FROM xp_events e JOIN habits h ON h.id = e.source_id WHERE h.kind = 'weekly'`,
          ),
          tasks: await one(
            `SELECT (SELECT count(*)::int FROM goal_tasks WHERE done_at IS NOT NULL) AS done,
                    (SELECT count(*)::int FROM xp_events WHERE source_type = 'task') AS awards`,
          ),
          sessions: await one(
            `SELECT (SELECT count(*)::int FROM morning_sessions) AS sessions,
                    (SELECT count(*)::int FROM xp_events WHERE source_type = 'morning') AS awards,
                    (SELECT count(*)::int FROM habit_logs l JOIN habits h ON h.id = l.habit_id WHERE h.system_key = 'morning') AS logs`,
          ),
        };
      });
      expect(ledger.total.xp).toBe(demo.me.progress.xp);
      expect(ledger.habitGaps.gaps).toBe(0);
      expect(ledger.habitExtras.extras).toBe(0);
      expect(ledger.weekly.awards).toBe(ledger.weekly.weeks_met);
      expect(ledger.weekly.awards).toBeGreaterThan(3);
      expect(ledger.tasks.awards).toBe(ledger.tasks.done);
      expect(ledger.sessions.awards).toBe(ledger.sessions.sessions);
      expect(ledger.sessions.logs).toBe(ledger.sessions.sessions);
    });

    it('agrees with the rules of the API: restating a seeded day changes nothing', async () => {
      const fresh = await startDemo(test);
      const yesterday = addDays(day, -1);
      const screen = (await fresh.agent.get(`${API}/today?day=${yesterday}`).expect(200)).body as Today;
      for (const habit of screen.habits.filter((candidate) => candidate.today.status === 'done')) {
        const body =
          habit.kind === 'count' || habit.kind === 'timed'
            ? { value: habit.today.value }
            : { status: 'done' };
        const result = (
          await fresh.agent.put(`${API}/habits/${habit.id}/logs/${yesterday}`).send(body).expect(200)
        ).body as {
          progress: { xp: number };
          perfectDay: boolean;
        };
        expect(result.progress.xp).toBe(fresh.me.progress.xp);
        expect(result.perfectDay).toBe(true);
      }
    });

    it('writes the demo in the language of the visitor', async () => {
      const visitor = await startDemo(test, 'pt-BR', TIMEZONE);
      const screen = (await visitor.agent.get(`${API}/today`).expect(200)).body as Today;
      expect(screen.habits.map((habit) => habit.name)).toEqual(
        expect.arrayContaining(['Sessão da manhã', 'Beber água', 'Sem açúcar adicionado', 'Aprender']),
      );
      expect(screen.tasks.map((task) => task.goalTitle)).toEqual(expect.arrayContaining(['Correr 10 km']));
      expect(screen.progress.xp).toBe(view.progress.xp);
    });
  });
});
