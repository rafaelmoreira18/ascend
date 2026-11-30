import { addDays } from '@ascend/domain';
import { DAILY_SERIES_SQL } from '../src/modules/insights/sql/daily-series.sql';
import { PERIOD_SUMMARY_SQL } from '../src/modules/insights/sql/period-summary.sql';
import type { Signed, TestApp } from './support/app';
import { API, TIMEZONE, asOwner, asRuntimeRole, createTestApp, startDemo, today } from './support/app';
import { habitClient } from './support/habits';

/* eslint-disable @typescript-eslint/no-explicit-any -- the answers and the plans are read as plain JSON */

/** Enough demo accounts for the planner to face a table where one user is a small part of the rows. */
const ACCOUNTS = 12;

interface PlanNode {
  'Node Type': string;
  'Relation Name'?: string;
  'Index Name'?: string;
  Plans?: PlanNode[];
}

function flatten(node: PlanNode): PlanNode[] {
  return [node, ...(node.Plans ?? []).flatMap(flatten)];
}

/** The plan PostgreSQL chooses for a statement, as the runtime role and scoped to one user. */
async function explain(userId: string, sql: string, params: unknown[]): Promise<PlanNode[]> {
  return asRuntimeRole(userId, async (client) => {
    const { rows } = await client.query(`EXPLAIN (FORMAT JSON) ${sql}`, params);
    return flatten((rows[0] as { 'QUERY PLAN': Array<{ Plan: PlanNode }> })['QUERY PLAN'][0]!.Plan);
  });
}

/** How each table is reached: `Seq Scan`, or the name of the index. */
function access(plan: PlanNode[], table: string): string[] {
  const indexes: Record<string, string> = {
    habit_logs_user_day: 'habit_logs',
    habit_logs_habit_id_day_key: 'habit_logs',
    xp_events_user_day: 'xp_events',
    xp_events_user_id_source_type_source_id_day_key: 'xp_events',
  };
  return plan.flatMap((node) => {
    if (node['Node Type'] === 'Seq Scan' && node['Relation Name'] === table) return ['Seq Scan'];
    if (node['Index Name'] && indexes[node['Index Name']] === table) return [node['Index Name']];
    return [];
  });
}

describe('insights on the demo account', () => {
  let test: TestApp;
  let demo: Signed;
  const day = today();
  const get = async (path: string) => (await demo.agent.get(`${API}${path}`).expect(200)).body;

  beforeAll(async () => {
    test = await createTestApp();
    for (let i = 0; i < ACCOUNTS; i += 1) demo = await startDemo(test);
    // Fresh statistics, as autovacuum keeps them in production.
    await asOwner('ANALYZE habits, habit_logs, xp_events');
  });

  afterAll(async () => {
    await test.close();
  });

  describe('query plans', () => {
    it('reads the year of the heatmap through the (user_id, day) indexes', async () => {
      const plan = await explain(demo.me.id, DAILY_SERIES_SQL, [addDays(day, -364), day, day, TIMEZONE]);
      expect(access(plan, 'habit_logs')).toEqual(['habit_logs_user_day']);
      expect(access(plan, 'xp_events')).toEqual(['xp_events_user_day']);
    });

    it('reads two 90-day periods of the summary through the (user_id, day) indexes', async () => {
      const params = [addDays(day, -179), day, day, TIMEZONE, addDays(day, -89)];
      const plan = await explain(demo.me.id, PERIOD_SUMMARY_SQL, params);
      expect(access(plan, 'habit_logs')).toEqual(['habit_logs_user_day']);
      expect(access(plan, 'xp_events')).toEqual(['xp_events_user_day']);
    });
  });

  describe('agreement with the rest of the product', () => {
    it('has the perfect-day streak Today shows', async () => {
      const overview = await get('/insights/overview?days=90');
      const view = await get(`/today?day=${day}`);
      expect(overview.streak.current).toBe(view.summary.dayStreak);
      expect(overview.streak.current).toBeGreaterThanOrEqual(4);
      expect(overview.streak.best).toBeGreaterThanOrEqual(overview.streak.current);
      expect(overview.progress).toEqual(view.progress);
    });

    it('computes in SQL the streak the domain rules give, for every habit', async () => {
      const habits = await habitClient(() => demo.agent).list();
      expect(habits.length).toBeGreaterThanOrEqual(10);
      expect(new Set(habits.map((habit) => habit.kind)).size).toBe(5);
      for (const habit of habits) {
        const detail = await get(`/insights/habits/${habit.id}?days=90`);
        expect([habit.name, detail.streak]).toEqual([habit.name, habit.streak]);
        expect(detail.history).toHaveLength(90);
        expect(detail.values === null).toBe(habit.kind !== 'count' && habit.kind !== 'timed');
      }
    });

    it('keeps the totals, the daily series and the heatmap consistent with each other', async () => {
      const overview = await get('/insights/overview?days=90');
      const sum = (key: string) =>
        overview.series.reduce((total: number, entry: any) => total + entry[key], 0);
      expect(overview.series).toHaveLength(90);
      expect(sum('xp')).toBe(overview.xp.total);
      expect(sum('scheduled')).toBe(overview.completion.scheduled);
      expect(sum('done')).toBe(overview.completion.done);
      expect(overview.series.filter((entry: any) => entry.perfect)).toHaveLength(overview.perfectDays.count);
      // The 90 days of the demo are the whole ledger.
      expect(overview.xp.total).toBe(overview.progress.xp);

      const daily = overview.habits.filter((habit: any) => habit.unit === 'days');
      expect(daily.reduce((total: number, habit: any) => total + habit.scheduled, 0)).toBe(
        overview.completion.scheduled,
      );
      expect(overview.weekdays.reduce((total: number, entry: any) => total + entry.done, 0)).toBe(
        overview.completion.done,
      );

      const heatmap = await get('/insights/heatmap');
      expect(heatmap.days.slice(-90)).toEqual(overview.series);
      expect(heatmap.totals.xp).toBe(overview.xp.total);
      expect(heatmap.totals.perfectDays).toBe(overview.perfectDays.count);
    });

    it('agrees with the ledger on which days were perfect', async () => {
      const overview = await get('/insights/overview?days=90');
      // A perfect day is exactly a day on which everything expected was done.
      for (const entry of overview.series.slice(0, -1)) {
        expect([entry.day, entry.perfect]).toEqual([
          entry.day,
          entry.scheduled > 0 && entry.done === entry.scheduled,
        ]);
      }
    });

    it('shows the three seeded assessments and where the effort went', async () => {
      const wheel = await get('/insights/wheel?days=90');
      expect(wheel.assessments.map((assessment: any) => assessment.assessedOn)).toEqual(
        [63, 32, 2].map((daysAgo) => addDays(day, -daysAgo)),
      );
      expect(wheel.assessments.every((assessment: any) => assessment.scores.length === 11)).toBe(true);
      const health = wheel.areas.find((area: any) => area.key === 'health');
      expect(health).toMatchObject({ firstScore: 4, latestScore: 7, change: 3 });
      expect(health.effort.habitCompletions).toBeGreaterThan(0);
      const shares = wheel.areas.reduce((total: number, area: any) => total + area.effort.share, 0);
      expect(shares).toBeCloseTo(1, 2);
    });

    it('paces the four seeded goals', async () => {
      const goals = await get('/insights/goals');
      expect(goals).toHaveLength(4);
      for (const goal of goals) {
        expect(goal.tasksTotal).toBeGreaterThan(0);
        expect(goal.progress).toBeCloseTo(goal.tasksDone / goal.tasksTotal, 3);
        expect(['ahead', 'on_track', 'behind', 'overdue', 'open', 'complete']).toContain(goal.pace);
      }
    });
  });
});
