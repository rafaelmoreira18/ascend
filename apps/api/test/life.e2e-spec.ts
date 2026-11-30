import { addDays } from '@ascend/domain';
import type TestAgent from 'supertest/lib/agent';
import type { Me, TestApp } from './support/app';
import { API, asRuntimeRole, createTestApp, signUp, startDemo, today } from './support/app';

interface LifeArea {
  id: string;
  key: string;
  name: string;
  color: string;
  icon: string;
  position: number;
  archivedAt: string | null;
}

interface Assessment {
  id: string;
  day: string;
  note: string | null;
  scores: Array<{ lifeAreaId: string; score: number }>;
  average: number | null;
  lowest: string[];
  xpAwarded?: number;
  progress?: { xp: number };
}

describe('life wheel', () => {
  let test: TestApp;
  let agent: TestAgent;
  const day = today();

  const areas = async (query = '') =>
    (await agent.get(`${API}/life-areas${query}`).expect(200)).body as LifeArea[];
  const me = async () => (await agent.get(`${API}/me`).expect(200)).body as Me;
  const scoresFor = (list: LifeArea[], score: (area: LifeArea, index: number) => number) =>
    list.map((area, index) => ({ lifeAreaId: area.id, score: score(area, index) }));

  beforeAll(async () => {
    test = await createTestApp();
  });

  afterAll(async () => {
    await test.close();
  });

  beforeEach(async () => {
    agent = (await signUp(test)).agent;
  });

  describe('life areas', () => {
    it('starts with the eleven defaults in wheel order', async () => {
      const list = await areas();
      expect(list.map((area) => area.key)).toEqual([
        'health',
        'emotional',
        'intellectual',
        'career',
        'financial',
        'family',
        'relationship',
        'social',
        'spiritual',
        'contribution',
        'leisure',
      ]);
      expect(list.map((area) => area.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      expect(list[0]).toMatchObject({ name: 'Health', color: 'emerald', icon: 'activity', archivedAt: null });
    });

    it('creates an area at the end with a slug of its name', async () => {
      const created = (
        await agent.post(`${API}/life-areas`).send({ name: '  Viagens & Mundo ', color: 'sky' }).expect(201)
      ).body as LifeArea;
      expect(created).toMatchObject({
        name: 'Viagens & Mundo',
        key: 'viagens-mundo',
        color: 'sky',
        icon: 'sparkles',
        position: 11,
        archivedAt: null,
      });
      const again = (
        await agent
          .post(`${API}/life-areas`)
          .send({ name: 'Viagens Mundo', color: 'rose', icon: 'compass' })
          .expect(201)
      ).body as LifeArea;
      expect(again).toMatchObject({ key: 'viagens-mundo-2', icon: 'compass', position: 12 });
    });

    it('renames, recolours and moves an area, shifting the others', async () => {
      const before = await areas();
      const leisure = before.at(-1)!;
      const moved = (
        await agent
          .patch(`${API}/life-areas/${leisure.id}`)
          .send({ name: 'Play', color: 'teal', position: 1 })
          .expect(200)
      ).body as LifeArea;
      expect(moved).toMatchObject({ name: 'Play', color: 'teal', key: 'leisure', position: 1 });
      const after = await areas();
      expect(after.map((area) => area.key).slice(0, 4)).toEqual([
        'health',
        'leisure',
        'emotional',
        'intellectual',
      ]);
      expect(after.map((area) => area.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      // A position past the end means "last".
      await agent.patch(`${API}/life-areas/${leisure.id}`).send({ position: 99 }).expect(200);
      expect((await areas()).at(-1)!.key).toBe('leisure');
    });

    it('archives and restores, keeping the wheel without gaps', async () => {
      const [health, emotional] = await areas();
      const archived = (await agent.post(`${API}/life-areas/${health!.id}/archive`).expect(200))
        .body as LifeArea;
      expect(archived.archivedAt).not.toBeNull();
      // Repeating the request changes nothing.
      await agent.post(`${API}/life-areas/${health!.id}/archive`).expect(200);

      const active = await areas();
      expect(active).toHaveLength(10);
      expect(active[0]!.id).toBe(emotional!.id);
      expect(active.map((area) => area.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      expect(await areas('?includeArchived=true')).toHaveLength(11);

      const moving = await agent.patch(`${API}/life-areas/${health!.id}`).send({ position: 0 }).expect(409);
      expect(moving.body.code).toBe('life_area_archived');

      const restored = (await agent.post(`${API}/life-areas/${health!.id}/restore`).expect(200))
        .body as LifeArea;
      expect(restored).toMatchObject({ archivedAt: null, position: 10 });
    });

    it('keeps at least three areas and at most fourteen', async () => {
      const list = await areas();
      for (const area of list.slice(3)) await agent.post(`${API}/life-areas/${area.id}/archive`).expect(200);
      const refused = await agent.post(`${API}/life-areas/${list[0]!.id}/archive`).expect(409);
      expect(refused.body.code).toBe('life_area_minimum');

      for (let n = 0; n < 11; n += 1) {
        await agent
          .post(`${API}/life-areas`)
          .send({ name: `Extra ${n}`, color: 'lime' })
          .expect(201);
      }
      const full = await agent
        .post(`${API}/life-areas`)
        .send({ name: 'One too many', color: 'lime' })
        .expect(409);
      expect(full.body.code).toBe('life_area_limit');
      const restore = await agent.post(`${API}/life-areas/${list[5]!.id}/restore`).expect(409);
      expect(restore.body.code).toBe('life_area_limit');
    });

    it('validates the input', async () => {
      const response = await agent
        .post(`${API}/life-areas`)
        .send({ name: ' ', color: 'pink', icon: 'Bad Icon' })
        .expect(422);
      expect(response.body.code).toBe('validation_failed');
      expect(Object.keys(response.body.fields).sort()).toEqual(['color', 'icon', 'name']);
      await agent.patch(`${API}/life-areas/not-an-id`).send({ name: 'X' }).expect(404);
      const [first] = await areas();
      await agent.patch(`${API}/life-areas/${first!.id}`).send({ position: -1 }).expect(422);
      await agent
        .post(`${API}/life-areas`)
        .send({ name: 'No header', color: 'sky' })
        .unset('X-Requested-With')
        .expect(403);
    });
  });

  describe('assessments', () => {
    it('stores one score per active area, awards 30 XP and ends onboarding', async () => {
      expect((await me()).onboarded).toBe(false);
      const list = await areas();
      const xpBefore = (await me()).progress.xp;

      const result = (
        await agent
          .put(`${API}/wheel-assessments/${day}`)
          .send({ scores: scoresFor(list, (_area, index) => index % 11), note: '  A first look  ' })
          .expect(200)
      ).body as Assessment;

      expect(result).toMatchObject({ day, note: 'A first look', average: 5, xpAwarded: 30 });
      expect(result.scores.map((item) => item.lifeAreaId)).toEqual(list.map((area) => area.id));
      expect(result.scores.map((item) => item.score)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      // The two lowest, lowest first.
      expect(result.lowest).toEqual([list[0]!.id, list[1]!.id]);
      expect(result.progress!.xp).toBe(xpBefore + 30);
      expect((await me()).onboarded).toBe(true);
    });

    it('replaces the assessment of the same day without awarding twice', async () => {
      const list = await areas();
      const first = (
        await agent
          .put(`${API}/wheel-assessments/${day}`)
          .send({ scores: scoresFor(list, () => 5), note: 'Flat' })
          .expect(200)
      ).body as Assessment;
      const second = (
        await agent
          .put(`${API}/wheel-assessments/${day}`)
          .send({ scores: scoresFor(list, (area) => (area.key === 'leisure' ? 2 : 8)) })
          .expect(200)
      ).body as Assessment;

      expect(second.id).toBe(first.id);
      expect(second.note).toBeNull();
      expect(second.progress!.xp).toBe(first.progress!.xp);
      // Ties go to the area that comes first in the wheel.
      expect(first.lowest).toEqual([list[0]!.id, list[1]!.id]);
      expect(second.lowest).toEqual([list.at(-1)!.id, list[0]!.id]);
      const all = (await agent.get(`${API}/wheel-assessments`).expect(200)).body as Assessment[];
      expect(all).toHaveLength(1);
      expect(all[0]!.scores.find((item) => item.lifeAreaId === list.at(-1)!.id)!.score).toBe(2);
    });

    it('lists newest first and suggests only areas that are still active', async () => {
      const list = await areas();
      const yesterday = addDays(day, -1);
      await agent
        .put(`${API}/wheel-assessments/${yesterday}`)
        .send({ scores: scoresFor(list, (_area, index) => (index === 0 ? 1 : 6)) })
        .expect(200);
      await agent
        .put(`${API}/wheel-assessments/${day}`)
        .send({ scores: scoresFor(list, () => 7) })
        .expect(200);

      let all = (await agent.get(`${API}/wheel-assessments`).expect(200)).body as Assessment[];
      expect(all.map((item) => item.day)).toEqual([day, yesterday]);
      expect(all[1]!.lowest[0]).toBe(list[0]!.id);

      // The archived area keeps its past score but is no longer suggested, nor asked for again.
      await agent.post(`${API}/life-areas/${list[0]!.id}/archive`).expect(200);
      all = (await agent.get(`${API}/wheel-assessments`).expect(200)).body as Assessment[];
      expect(all[1]!.scores).toHaveLength(11);
      expect(all[1]!.lowest).toEqual([list[1]!.id, list[2]!.id]);
      await agent
        .put(`${API}/wheel-assessments/${day}`)
        .send({ scores: scoresFor(list.slice(1), () => 4) })
        .expect(200);
    });

    it('refuses incomplete, foreign, repeated or out-of-range scores and days', async () => {
      const list = await areas();
      const put = (body: unknown, on = day) =>
        agent.put(`${API}/wheel-assessments/${on}`).send(body as object);
      const full = scoresFor(list, () => 5);

      expect((await put({ scores: full.slice(1) }).expect(422)).body.fields).toEqual({
        scores: ['incomplete'],
      });
      expect(
        (
          await put({
            scores: [...full.slice(1), { lifeAreaId: '018f0000-0000-7000-8000-000000000000', score: 5 }],
          }).expect(422)
        ).body.fields,
      ).toEqual({ scores: ['unknownArea'] });
      expect((await put({ scores: [...full.slice(1), full[1]] }).expect(422)).body.fields).toEqual({
        scores: ['duplicateArea'],
      });
      expect(
        (await put({ scores: [{ ...full[0], score: 11 }, ...full.slice(1)] }).expect(422)).body.code,
      ).toBe('validation_failed');
      expect((await put({ scores: [] }).expect(422)).body.code).toBe('validation_failed');
      expect((await put({ scores: full }, addDays(day, -8)).expect(422)).body.code).toBe('day_out_of_range');
      expect((await put({ scores: full }, addDays(day, 2)).expect(422)).body.code).toBe('day_out_of_range');
      await put({ scores: full }, 'yesterday').expect(422);
      expect((await agent.get(`${API}/wheel-assessments`).expect(200)).body).toEqual([]);
    });

    it('serves the three assessments of the demo, each with every area and a suggestion', async () => {
      const demo = await startDemo(test);
      const all = (await demo.agent.get(`${API}/wheel-assessments`).expect(200)).body as Assessment[];
      expect(all).toHaveLength(3);
      expect(all.every((item) => item.scores.length === 11 && item.lowest.length === 2)).toBe(true);
      expect(all[0]!.day > all[1]!.day && all[1]!.day > all[2]!.day).toBe(true);
      expect(demo.me.onboarded).toBe(true);
    });
  });

  describe('isolation', () => {
    it("cannot see, change or score another user's areas", async () => {
      const mine = await areas();
      const other = await signUp(test);
      const theirs = (await other.agent.get(`${API}/life-areas`).expect(200)).body as LifeArea[];
      expect(theirs.some((area) => mine.some((own) => own.id === area.id))).toBe(false);

      await other.agent.patch(`${API}/life-areas/${mine[0]!.id}`).send({ name: 'Taken' }).expect(404);
      await other.agent.post(`${API}/life-areas/${mine[0]!.id}/archive`).expect(404);
      const mixed = await other.agent
        .put(`${API}/wheel-assessments/${day}`)
        .send({ scores: [...scoresFor(theirs.slice(1), () => 5), { lifeAreaId: mine[0]!.id, score: 5 }] })
        .expect(422);
      expect(mixed.body.fields).toEqual({ scores: ['unknownArea'] });

      await agent
        .put(`${API}/wheel-assessments/${day}`)
        .send({ scores: scoresFor(mine, () => 6) })
        .expect(200);
      expect((await other.agent.get(`${API}/wheel-assessments`).expect(200)).body).toEqual([]);
      expect((await areas())[0]!.name).toBe('Health');

      // Straight in SQL, as the runtime role acting as the other user.
      const leaked = await asRuntimeRole(other.me.id, async (client) => ({
        scores: (
          await client.query('SELECT count(*)::int AS n FROM wheel_scores WHERE life_area_id = $1', [
            mine[0]!.id,
          ])
        ).rows[0].n as number,
        assessments: (await client.query('SELECT count(*)::int AS n FROM wheel_assessments')).rows[0]
          .n as number,
      }));
      expect(leaked).toEqual({ scores: 0, assessments: 0 });
    });
  });
});
