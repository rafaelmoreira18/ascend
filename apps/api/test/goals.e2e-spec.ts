import { addDays } from '@ascend/domain';
import type TestAgent from 'supertest/lib/agent';
import type { TestApp } from './support/app';
import { API, asRuntimeRole, createTestApp, signUp, startDemo, today } from './support/app';
import { habitClient } from './support/habits';

interface Task {
  id: string;
  goalId: string;
  title: string;
  dueOn: string | null;
  doneAt: string | null;
  doneOn: string | null;
  position: number;
  xpAwarded?: number;
  progress?: { xp: number };
}

interface Goal {
  id: string;
  title: string;
  result: string;
  purpose: string;
  targetDate: string | null;
  lifeAreaId: string | null;
  status: string;
  achievedAt: string | null;
  imageFileId: string | null;
  position: number;
  taskTotal: number;
  taskDone: number;
  progress: number;
  habitCount: number;
  habitRate: number | null;
  tasks?: Task[];
  habits?: Array<{ id: string; name: string; completionRate: number | null; streak: { current: number } }>;
  xpAwarded?: number;
  account?: { xp: number };
}

interface TodayView {
  tasks: Array<{
    id: string;
    goalId: string;
    goalTitle: string;
    title: string;
    dueOn: string | null;
    overdue: boolean;
    doneAt: string | null;
  }>;
}

const GOAL = {
  title: 'Run a 10K',
  result: 'Finish a 10 km race in under 60 minutes',
  purpose: 'To have energy for the people I love',
};

describe('goals and tasks', () => {
  let test: TestApp;
  let agent: TestAgent;
  let userId: string;
  const day = today();
  const habits = habitClient(() => agent);

  const createGoal = async (body: Record<string, unknown> = {}) =>
    (
      await agent
        .post(`${API}/goals`)
        .send({ ...GOAL, ...body })
        .expect(201)
    ).body as Goal;
  const getGoal = async (id: string) => (await agent.get(`${API}/goals/${id}`).expect(200)).body as Goal;
  const listGoals = async (query = '') =>
    (await agent.get(`${API}/goals${query}`).expect(200)).body as Goal[];
  const addTask = async (goalId: string, body: Record<string, unknown>) =>
    (await agent.post(`${API}/goals/${goalId}/tasks`).send(body).expect(201)).body as Task;
  const todayView = async () => (await agent.get(`${API}/today`).expect(200)).body as TodayView;
  const areaId = (key: string) =>
    asRuntimeRole(
      userId,
      async (client) =>
        (await client.query('SELECT id FROM life_areas WHERE key = $1', [key])).rows[0].id as string,
    );

  beforeAll(async () => {
    test = await createTestApp();
  });

  afterAll(async () => {
    await test.close();
  });

  beforeEach(async () => {
    const signed = await signUp(test);
    agent = signed.agent;
    userId = signed.me.id;
  });

  describe('goals', () => {
    it('creates a goal with result and purpose, in a life area', async () => {
      const lifeAreaId = await areaId('health');
      const goal = await createGoal({ title: '  Run a 10K ', lifeAreaId, targetDate: addDays(day, 40) });
      expect(goal).toMatchObject({
        ...GOAL,
        lifeAreaId,
        targetDate: addDays(day, 40),
        status: 'active',
        achievedAt: null,
        imageFileId: null,
        position: 0,
        taskTotal: 0,
        taskDone: 0,
        progress: 0,
        habitCount: 0,
        habitRate: null,
        tasks: [],
        habits: [],
      });
      expect((await createGoal({ title: 'Second' })).position).toBe(1);
      expect((await listGoals()).map((item) => item.title)).toEqual(['Run a 10K', 'Second']);
    });

    it('requires a title, a result and a purpose', async () => {
      const response = await agent
        .post(`${API}/goals`)
        .send({ title: 'No why', result: '  ', targetDate: '2026-02-30', lifeAreaId: 'x' })
        .expect(422);
      expect(response.body.code).toBe('validation_failed');
      expect(Object.keys(response.body.fields).sort()).toEqual([
        'lifeAreaId',
        'purpose',
        'result',
        'targetDate',
      ]);
      await agent.get(`${API}/goals?status=done`).expect(422);
      await agent.get(`${API}/goals/not-an-id`).expect(404);
    });

    it('patches fields, clearing the optional ones with null', async () => {
      const goal = await createGoal({ lifeAreaId: await areaId('career'), targetDate: addDays(day, 10) });
      const patched = (
        await agent
          .patch(`${API}/goals/${goal.id}`)
          .send({ purpose: 'A better why', targetDate: null, lifeAreaId: null })
          .expect(200)
      ).body as Goal;
      expect(patched).toMatchObject({
        title: GOAL.title,
        purpose: 'A better why',
        targetDate: null,
        lifeAreaId: null,
      });
      await agent.patch(`${API}/goals/${goal.id}`).send({ title: '' }).expect(422);
    });

    it('computes progress from tasks and the 30-day rate of linked habits', async () => {
      const goal = await createGoal();
      const first = await addTask(goal.id, { title: 'One' });
      await addTask(goal.id, { title: 'Two' });
      await addTask(goal.id, { title: 'Three' });
      await addTask(goal.id, { title: 'Four' });
      await agent.post(`${API}/tasks/${first.id}/done`).send({}).expect(200);

      const habit = await habits.create({ name: 'Run', kind: 'build', goalId: goal.id });
      // Three days of history: done, missed, done; today is still open.
      await habits.log(habit.id, addDays(day, -3), { status: 'done' });
      await habits.log(habit.id, addDays(day, -1), { status: 'done' });
      await habits.create({ name: 'Not linked', kind: 'build' });

      const detail = await getGoal(goal.id);
      expect(detail).toMatchObject({ taskTotal: 4, taskDone: 1, progress: 0.25, habitCount: 1 });
      expect(detail.habitRate).toBeCloseTo(2 / 3);
      expect(detail.habits).toHaveLength(1);
      expect(detail.habits![0]).toMatchObject({ id: habit.id, name: 'Run', streak: { current: 1 } });
      expect(detail.habits![0]!.completionRate).toBeCloseTo(2 / 3);
      const [listed] = await listGoals();
      expect(listed).toMatchObject({ progress: 0.25, habitCount: 1 });
      expect(listed!.habitRate).toBeCloseTo(2 / 3);
    });

    it('achieves for 200 XP, reopens taking it back, and archives', async () => {
      const goal = await createGoal();
      const xp = await habits.xp();

      const achieved = (await agent.post(`${API}/goals/${goal.id}/achieve`).expect(200)).body as Goal;
      expect(achieved).toMatchObject({ status: 'achieved', xpAwarded: 200 });
      expect(achieved.achievedAt).not.toBeNull();
      expect(achieved.account!.xp).toBe(xp + 200);
      // Repeating is harmless.
      const again = (await agent.post(`${API}/goals/${goal.id}/achieve`).expect(200)).body as Goal;
      expect(again.account!.xp).toBe(xp + 200);

      const refused = await agent.post(`${API}/goals/${goal.id}/archive`).expect(409);
      expect(refused.body.code).toBe('goal_achieved');

      const reopened = (await agent.post(`${API}/goals/${goal.id}/reopen`).expect(200)).body as Goal;
      expect(reopened).toMatchObject({ status: 'active', achievedAt: null, xpAwarded: 0 });
      expect(reopened.account!.xp).toBe(xp);

      const archived = (await agent.post(`${API}/goals/${goal.id}/archive`).expect(200)).body as Goal;
      expect(archived.status).toBe('archived');
      const blocked = await agent.post(`${API}/goals/${goal.id}/achieve`).expect(409);
      expect(blocked.body.code).toBe('goal_archived');

      expect(await listGoals('?status=active')).toEqual([]);
      expect((await listGoals('?status=archived')).map((item) => item.id)).toEqual([goal.id]);
      expect(await listGoals()).toHaveLength(1);
      await agent.post(`${API}/goals/${goal.id}/reopen`).expect(200);
      expect(await listGoals('?status=active')).toHaveLength(1);
    });
  });

  describe('tasks', () => {
    it('adds, edits and reorders tasks', async () => {
      const goal = await createGoal();
      const a = await addTask(goal.id, { title: ' Buy shoes ', dueOn: day });
      const b = await addTask(goal.id, { title: 'Pick a race' });
      const c = await addTask(goal.id, { title: 'First 5K' });
      expect(a).toMatchObject({
        goalId: goal.id,
        title: 'Buy shoes',
        dueOn: day,
        doneAt: null,
        doneOn: null,
        position: 0,
      });
      expect([b.position, c.position]).toEqual([1, 2]);

      const edited = (
        await agent
          .patch(`${API}/tasks/${a.id}`)
          .send({ title: 'Buy running shoes', dueOn: null })
          .expect(200)
      ).body as Task;
      expect(edited).toMatchObject({ title: 'Buy running shoes', dueOn: null, position: 0 });

      const moved = (await agent.patch(`${API}/tasks/${c.id}`).send({ position: 0 }).expect(200))
        .body as Task;
      expect(moved.position).toBe(0);
      expect((await getGoal(goal.id)).tasks!.map((task) => [task.title, task.position])).toEqual([
        ['First 5K', 0],
        ['Buy running shoes', 1],
        ['Pick a race', 2],
      ]);

      await agent.delete(`${API}/tasks/${a.id}`).expect(204);
      expect((await getGoal(goal.id)).tasks!.map((task) => [task.title, task.position])).toEqual([
        ['First 5K', 0],
        ['Pick a race', 1],
      ]);
      await agent.delete(`${API}/tasks/${a.id}`).expect(404);
    });

    it('validates task input', async () => {
      const goal = await createGoal();
      const response = await agent
        .post(`${API}/goals/${goal.id}/tasks`)
        .send({ title: '', dueOn: 'soon' })
        .expect(422);
      expect(Object.keys(response.body.fields).sort()).toEqual(['dueOn', 'title']);
      await agent
        .post(`${API}/goals/018f0000-0000-7000-8000-000000000000/tasks`)
        .send({ title: 'Lost' })
        .expect(404);
      const task = await addTask(goal.id, { title: 'Real' });
      await agent.patch(`${API}/tasks/${task.id}`).send({ position: 1.5 }).expect(422);
      const far = await agent
        .post(`${API}/tasks/${task.id}/done`)
        .send({ day: addDays(day, -9) })
        .expect(422);
      expect(far.body.code).toBe('day_out_of_range');
    });

    it('awards 15 XP once when done and removes it when undone', async () => {
      const goal = await createGoal();
      const task = await addTask(goal.id, { title: 'Sign up' });
      const xp = await habits.xp();

      const done = (await agent.post(`${API}/tasks/${task.id}/done`).send({ day }).expect(200)).body as Task;
      expect(done).toMatchObject({ doneOn: day, xpAwarded: 15 });
      expect(done.doneAt).not.toBeNull();
      expect(done.progress!.xp).toBe(xp + 15);

      // The first check wins: a replay on another day changes nothing.
      const replay = (
        await agent
          .post(`${API}/tasks/${task.id}/done`)
          .send({ day: addDays(day, -1) })
          .expect(200)
      ).body as Task;
      expect(replay).toMatchObject({ doneOn: day, doneAt: done.doneAt, xpAwarded: 15 });
      expect(replay.progress!.xp).toBe(xp + 15);

      const undone = (await agent.post(`${API}/tasks/${task.id}/undone`).expect(200)).body as Task;
      expect(undone).toMatchObject({ doneOn: null, doneAt: null, xpAwarded: 0 });
      expect(undone.progress!.xp).toBe(xp);
      expect((await agent.post(`${API}/tasks/${task.id}/undone`).expect(200)).body.progress.xp).toBe(xp);

      // Done on an earlier day: the XP belongs to that day.
      await agent
        .post(`${API}/tasks/${task.id}/done`)
        .send({ day: addDays(day, -2) })
        .expect(200);
      const ledger = await asRuntimeRole(
        userId,
        async (client) =>
          (await client.query(`SELECT day::text, amount FROM xp_events WHERE source_type = 'task'`)).rows,
      );
      expect(ledger).toEqual([{ day: addDays(day, -2), amount: 15 }]);
    });

    it('replays a done with the same idempotency key without awarding twice', async () => {
      const goal = await createGoal();
      const task = await addTask(goal.id, { title: 'Once' });
      const xp = await habits.xp();
      const send = () =>
        agent.post(`${API}/tasks/${task.id}/done`).set('Idempotency-Key', `done-${task.id}`).send({ day });
      const first = await send().expect(200);
      const second = await send().expect(200);
      expect(second.headers['idempotency-replayed']).toBe('true');
      expect(second.body).toEqual(first.body);
      expect(await habits.xp()).toBe(xp + 15);
    });
  });

  describe('Today', () => {
    it('shows tasks due today or overdue, keeps the ones done today, and follows the goal', async () => {
      const goal = await createGoal();
      const other = await createGoal({ title: 'Read 12 books' });
      const dueToday = await addTask(goal.id, { title: 'Due today', dueOn: day });
      const overdue = await addTask(goal.id, { title: 'Overdue', dueOn: addDays(day, -3) });
      await addTask(goal.id, { title: 'Later', dueOn: addDays(day, 1) });
      const undated = await addTask(other.id, { title: 'No date' });
      const doneBefore = await addTask(other.id, { title: 'Done before', dueOn: addDays(day, -2) });
      await agent
        .post(`${API}/tasks/${doneBefore.id}/done`)
        .send({ day: addDays(day, -1) })
        .expect(200);

      let view = await todayView();
      expect(view.tasks.map((task) => task.title)).toEqual(['Overdue', 'Due today']);
      expect(view.tasks[0]).toMatchObject({
        id: overdue.id,
        goalId: goal.id,
        goalTitle: 'Run a 10K',
        overdue: true,
        doneAt: null,
      });
      expect(view.tasks[1]).toMatchObject({ id: dueToday.id, overdue: false, dueOn: day });

      // Done today: both stay on the list, checked; an undated task done today joins them.
      await agent.post(`${API}/tasks/${overdue.id}/done`).send({ day }).expect(200);
      await agent.post(`${API}/tasks/${undated.id}/done`).send({ day }).expect(200);
      view = await todayView();
      expect(view.tasks.map((task) => [task.title, task.doneAt !== null, task.overdue])).toEqual([
        ['Due today', false, false],
        ['Overdue', true, false],
        ['No date', true, false],
      ]);

      await agent.post(`${API}/tasks/${overdue.id}/undone`).expect(200);
      expect((await todayView()).tasks.map((task) => task.title)).toEqual([
        'Overdue',
        'Due today',
        'No date',
      ]);

      // Tasks of a goal that is not active leave Today.
      await agent.post(`${API}/goals/${goal.id}/archive`).expect(200);
      expect((await todayView()).tasks.map((task) => task.title)).toEqual(['No date']);
    });

    it('serves the demo goals with progress, linked habits and the tasks Today shows', async () => {
      const demo = await startDemo(test);
      const goals = (await demo.agent.get(`${API}/goals?status=active`).expect(200)).body as Goal[];
      expect(goals).toHaveLength(4);
      expect(goals.every((goal) => goal.lifeAreaId !== null && goal.taskTotal >= 5)).toBe(true);
      expect(goals.map((goal) => goal.position)).toEqual([0, 1, 2, 3]);
      const run = goals.find((goal) => goal.title === 'Run a 10K')!;
      expect(run).toMatchObject({ taskTotal: 7, taskDone: 4 });
      expect(run.progress).toBeCloseTo(4 / 7);
      expect(goals.some((goal) => goal.habitCount > 0 && goal.habitRate !== null)).toBe(true);

      const detail = (await demo.agent.get(`${API}/goals/${run.id}`).expect(200)).body as Goal;
      expect(detail.tasks!.map((task) => task.position)).toEqual([0, 1, 2, 3, 4, 5, 6]);
      const view = (await demo.agent.get(`${API}/today`).expect(200)).body as TodayView;
      const open = detail.tasks!.filter((task) => !task.doneAt && task.dueOn !== null && task.dueOn <= day);
      expect(
        view.tasks
          .filter((task) => task.goalId === run.id)
          .map((task) => task.id)
          .sort(),
      ).toEqual(open.map((task) => task.id).sort());
    });
  });

  describe('isolation', () => {
    it("cannot read or write another user's goals and tasks", async () => {
      const goal = await createGoal({ lifeAreaId: await areaId('health') });
      const task = await addTask(goal.id, { title: 'Mine', dueOn: day });
      const health = await areaId('health');

      const other = await signUp(test);
      expect((await other.agent.get(`${API}/goals`).expect(200)).body).toEqual([]);
      await other.agent.get(`${API}/goals/${goal.id}`).expect(404);
      await other.agent.patch(`${API}/goals/${goal.id}`).send({ title: 'Taken' }).expect(404);
      for (const action of ['achieve', 'archive', 'reopen']) {
        await other.agent.post(`${API}/goals/${goal.id}/${action}`).expect(404);
      }
      await other.agent.post(`${API}/goals/${goal.id}/tasks`).send({ title: 'Planted' }).expect(404);
      await other.agent.patch(`${API}/tasks/${task.id}`).send({ title: 'Taken' }).expect(404);
      await other.agent.post(`${API}/tasks/${task.id}/done`).send({}).expect(404);
      await other.agent.post(`${API}/tasks/${task.id}/undone`).expect(404);
      await other.agent.delete(`${API}/tasks/${task.id}`).expect(404);

      // A goal cannot point at somebody else's life area.
      const foreign = await other.agent
        .post(`${API}/goals`)
        .send({ ...GOAL, lifeAreaId: health })
        .expect(422);
      expect(foreign.body.fields).toEqual({ lifeAreaId: ['notFound'] });

      const mine = await getGoal(goal.id);
      expect(mine).toMatchObject({ title: GOAL.title, status: 'active', taskTotal: 1, taskDone: 0 });
      expect((await other.agent.get(`${API}/today`).expect(200)).body.tasks).toEqual([]);

      const seen = await asRuntimeRole(other.me.id, async (client) => ({
        goals: (await client.query('SELECT count(*)::int AS n FROM goals')).rows[0].n as number,
        tasks: (await client.query('SELECT count(*)::int AS n FROM goal_tasks WHERE id = $1', [task.id]))
          .rows[0].n as number,
        updated: (await client.query(`UPDATE goal_tasks SET title = 'x' WHERE id = $1`, [task.id])).rowCount,
      }));
      expect(seen).toEqual({ goals: 0, tasks: 0, updated: 0 });
    });
  });
});
