import type TestAgent from 'supertest/lib/agent';
import { API, asOwner, asRuntimeRole, signUp, today } from './support/app';
import type { Habit } from './support/habits';
import { habitClient } from './support/habits';
import type { Episode, LearnTestApp, Listening, Show, ShowPage } from './support/learn';
import { createLearnTestApp } from './support/learn';

describe('learn: follows, queue and listening', () => {
  let test: LearnTestApp;
  let agent: TestAgent;
  let userId: string;
  let show: Show;
  let episodes: Episode[];
  const day = today();
  const habits = habitClient(() => agent);

  const get = async <T>(route: string) => (await agent.get(`${API}/podcasts/${route}`).expect(200)).body as T;
  const putQueue = async (episodeIds: string[]) =>
    (await agent.put(`${API}/podcasts/queue`).send({ episodeIds }).expect(200)).body as Episode[];
  const report = async (episodeId: string, body: Partial<Record<string, unknown>> = {}, key?: string) => {
    const request = agent.put(`${API}/podcasts/progress/${episodeId}`);
    if (key) void request.set('Idempotency-Key', key);
    const response = await request
      .send({ positionSeconds: 60, durationSeconds: 1800, listenedSeconds: 0, day, ...body })
      .expect(200);
    return response.body as Listening;
  };
  const learnHabit = async () => (await habits.list()).find((habit) => habit.systemKey === 'learn') as Habit;

  beforeAll(async () => {
    test = await createLearnTestApp();
    await asOwner('TRUNCATE podcast_shows CASCADE');
  });

  afterAll(async () => {
    await test.close();
  });

  /** A new member for each test, looking at the same show: the catalog is shared, the rest is theirs. */
  beforeEach(async () => {
    const signed = await signUp(test);
    agent = signed.agent;
    userId = signed.me.id;
    show = (await get<Show[]>('search?q=stoic'))[0] as Show;
    episodes = (await get<ShowPage>(`shows/${show.id}`)).episodes;
  });

  describe('follows', () => {
    it('follows and unfollows a show, idempotently', async () => {
      expect(await get<Show[]>('follows')).toEqual([]);
      const followed = (await agent.put(`${API}/podcasts/follows/${show.id}`).expect(200)).body as Show;
      expect(followed).toMatchObject({ id: show.id, title: 'The Daily Stoic', followed: true });
      await agent.put(`${API}/podcasts/follows/${show.id}`).expect(200);

      expect((await get<Show[]>('follows')).map((item) => item.id)).toEqual([show.id]);
      expect((await get<Show[]>('search?q=stoic'))[0]?.followed).toBe(true);
      expect((await get<ShowPage>(`shows/${show.id}`)).show.followed).toBe(true);

      await agent.delete(`${API}/podcasts/follows/${show.id}`).expect(204);
      await agent.delete(`${API}/podcasts/follows/${show.id}`).expect(204);
      expect(await get<Show[]>('follows')).toEqual([]);
    });

    it('lists the latest follow first', async () => {
      const other = (await get<Show[]>('search?q=stoic'))[1] as Show;
      await agent.put(`${API}/podcasts/follows/${show.id}`).expect(200);
      await agent.put(`${API}/podcasts/follows/${other.id}`).expect(200);
      expect((await get<Show[]>('follows')).map((item) => item.id)).toEqual([other.id, show.id]);
    });

    it('answers 404 for a show that is not in the catalog and needs the CSRF header', async () => {
      await agent.put(`${API}/podcasts/follows/0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b`).expect(404);
      await agent.put(`${API}/podcasts/follows/nope`).expect(404);
      const response = await agent.put(`${API}/podcasts/follows/${show.id}`).unset('X-Requested-With');
      expect(response.status).toBe(403);
    });
  });

  describe('queue', () => {
    it('replaces the whole queue and keeps its order', async () => {
      const [a, b, c] = episodes.map((episode) => episode.id) as [string, string, string];
      expect(await get<Episode[]>('queue')).toEqual([]);

      const queue = await putQueue([b, a]);
      expect(queue.map((episode) => episode.id)).toEqual([b, a]);
      expect(queue[0]).toMatchObject({ queued: true, showTitle: 'The Daily Stoic' });

      expect((await putQueue([c, a, b])).map((episode) => episode.id)).toEqual([c, a, b]);
      expect((await putQueue([a])).map((episode) => episode.id)).toEqual([a]);
      expect((await get<Episode[]>('queue')).map((episode) => episode.id)).toEqual([a]);

      const listed = (await get<ShowPage>(`shows/${show.id}`)).episodes;
      expect(listed.filter((episode) => episode.queued).map((episode) => episode.id)).toEqual([a]);

      expect(await putQueue([])).toEqual([]);
    });

    it('refuses a queue it cannot keep, and leaves the current one alone', async () => {
      const [a, b] = episodes.map((episode) => episode.id) as [string, string];
      await putQueue([a, b]);
      const send = (body: unknown) =>
        agent
          .put(`${API}/podcasts/queue`)
          .send(body as object)
          .expect(422);

      expect((await send({ episodeIds: [a, '0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b'] })).body.fields).toEqual({
        episodeIds: ['notFound'],
      });
      expect((await send({ episodeIds: [a, a] })).body.fields).toEqual({ episodeIds: ['arrayUnique'] });
      expect((await send({ episodeIds: [a, 'not-an-id'] })).body.fields).toEqual({ episodeIds: ['isUuid'] });
      expect((await send({ episodeIds: 'everything' })).body.fields.episodeIds).toContain('isArray');
      expect((await send({})).body.fields.episodeIds).toContain('isArray');
      expect((await send({ episodeIds: [a], shuffle: true })).body.fields).toHaveProperty('shuffle');
      const tooMany = Array.from(
        { length: 101 },
        (_, i) => `0193a1b2-c3d4-7e5f-8a9b-${String(i).padStart(12, '0')}`,
      );
      expect((await send({ episodeIds: tooMany })).body.fields.episodeIds).toContain('arrayMaxSize');

      expect((await get<Episode[]>('queue')).map((episode) => episode.id)).toEqual([a, b]);
    });
  });

  describe('progress', () => {
    it('remembers where the user stopped and offers the episode to continue', async () => {
      const [first, second] = episodes as [Episode, Episode];
      expect(await get<Episode[]>('continue')).toEqual([]);

      const saved = await report(first.id, { positionSeconds: 734, durationSeconds: 2710 });
      expect(saved).toMatchObject({
        episodeId: first.id,
        positionSeconds: 734,
        durationSeconds: 2710,
        completed: false,
        day,
        daySeconds: 0,
        learnHabit: null,
      });
      await report(second.id, { positionSeconds: 100, durationSeconds: 900 });
      await report(first.id, { positionSeconds: 800, durationSeconds: 2710 });

      const resume = await get<Episode[]>('continue');
      expect(resume.map((episode) => episode.id)).toEqual([first.id, second.id]);
      expect(resume[0]?.progress).toMatchObject({
        positionSeconds: 800,
        durationSeconds: 2710,
        completed: false,
      });

      const listed = (await get<ShowPage>(`shows/${show.id}`)).episodes;
      expect(listed.find((episode) => episode.id === first.id)?.progress?.positionSeconds).toBe(800);
      expect(listed.find((episode) => episode.id === episodes[2]?.id)?.progress).toBeNull();
    });

    it('does not offer an episode that has barely started', async () => {
      await report(episodes[0]!.id, { positionSeconds: 4 });
      expect(await get<Episode[]>('continue')).toEqual([]);
    });

    it('finishes an episode near its end: out of "continue", out of the queue', async () => {
      const [first, second] = episodes as [Episode, Episode];
      await putQueue([first.id, second.id]);
      await report(first.id, { positionSeconds: 900, durationSeconds: 1800 });

      const done = await report(first.id, { positionSeconds: 1775, durationSeconds: 1800 });
      expect(done.completed).toBe(true);
      expect(await get<Episode[]>('continue')).toEqual([]);
      expect((await get<Episode[]>('queue')).map((episode) => episode.id)).toEqual([second.id]);
      const listed = (await get<ShowPage>(`shows/${show.id}`)).episodes;
      expect(listed.find((episode) => episode.id === first.id)?.progress?.completed).toBe(true);

      // Listening to it again from the start makes it unfinished again.
      await report(first.id, { positionSeconds: 120, durationSeconds: 1800 });
      expect((await get<Episode[]>('continue')).map((episode) => episode.id)).toEqual([first.id]);
    });

    it('never stores a position past the end', async () => {
      const saved = await report(episodes[0]!.id, { positionSeconds: 5000, durationSeconds: 1800 });
      expect(saved).toMatchObject({ positionSeconds: 1800, completed: true });
    });

    it('adds listening time to the day and, at the target, completes the learn habit once', async () => {
      const episode = episodes[0] as Episode;
      const habit = await learnHabit();
      expect(habit).toMatchObject({ kind: 'timed', target: 15, xp: 15 });
      const xpBefore = await habits.xp();

      const partial = await report(episode.id, { listenedSeconds: 450 }, 'report-1');
      expect(partial.daySeconds).toBe(450);
      expect(partial.learnHabit).toEqual({
        habitId: habit.id,
        minutes: 7,
        targetMinutes: 15,
        done: false,
        justCompleted: false,
        xpAwarded: 0,
      });
      expect(partial.progress.xp).toBe(xpBefore);

      // Still inside the same minute: the habit is not touched.
      expect((await report(episode.id, { listenedSeconds: 20 }, 'report-2')).learnHabit).toBeNull();

      const reached = await report(episode.id, { listenedSeconds: 430 }, 'report-3');
      expect(reached.daySeconds).toBe(900);
      expect(reached.learnHabit).toMatchObject({
        minutes: 15,
        done: true,
        justCompleted: true,
        xpAwarded: 15,
      });
      expect(reached.progress.xp).toBe(xpBefore + 15);

      const more = await report(episode.id, { listenedSeconds: 600 }, 'report-4');
      expect(more.daySeconds).toBe(1500);
      expect(more.learnHabit).toMatchObject({ minutes: 25, done: true, justCompleted: false, xpAwarded: 15 });
      expect(more.progress.xp).toBe(xpBefore + 15);

      const todayView = (await agent.get(`${API}/today?day=${day}`).expect(200)).body as {
        habits: Array<{
          systemKey: string | null;
          today: { status: string; value: number; xpAwarded: number };
        }>;
      };
      expect(todayView.habits.find((item) => item.systemKey === 'learn')?.today).toMatchObject({
        status: 'done',
        value: 25,
        xpAwarded: 15,
      });
      const ledger = await asRuntimeRole(userId, async (client) =>
        client.query(`SELECT amount FROM xp_events WHERE source_type = 'habit' AND source_id = $1`, [
          habit.id,
        ]),
      );
      expect(ledger.rows).toEqual([{ amount: 15 }]);
    });

    it('counts a retried report once', async () => {
      const episode = episodes[0] as Episode;
      const first = await report(episode.id, { listenedSeconds: 500 }, 'same-key');
      const replay = await agent
        .put(`${API}/podcasts/progress/${episode.id}`)
        .set('Idempotency-Key', 'same-key')
        .send({ positionSeconds: 60, durationSeconds: 1800, listenedSeconds: 500, day })
        .expect(200);
      expect(replay.headers['idempotency-replayed']).toBe('true');
      expect(replay.body).toEqual(first);
      expect((await report(episode.id)).daySeconds).toBe(500);
    });

    it('never lowers minutes that were logged by hand', async () => {
      const habit = await learnHabit();
      await habits.log(habit.id, day, { value: 40 });
      const listened = await report(episodes[0]!.id, { listenedSeconds: 300 });
      expect(listened.daySeconds).toBe(300);
      expect(listened.learnHabit).toBeNull();
      const state = await habits.log(habit.id, day, { value: 40 });
      expect(state).toMatchObject({ value: 40, status: 'done' });
    });

    it('keeps counting the time when the learn habit is archived, without touching it', async () => {
      const habit = await learnHabit();
      await agent.post(`${API}/habits/${habit.id}/archive`).expect(200);
      const listened = await report(episodes[0]!.id, { listenedSeconds: 600 });
      expect(listened).toMatchObject({ daySeconds: 600, learnHabit: null });
    });

    it('refuses reports that cannot be true', async () => {
      const route = `${API}/podcasts/progress/${episodes[0]!.id}`;
      const valid = { positionSeconds: 10, durationSeconds: 100, listenedSeconds: 5, day };
      const fields = async (body: Record<string, unknown>) =>
        (await agent.put(route).send(body).expect(422)).body.fields as Record<string, string[]>;

      expect(await fields({ ...valid, listenedSeconds: 601 })).toEqual({ listenedSeconds: ['max'] });
      expect(await fields({ ...valid, listenedSeconds: -1 })).toEqual({ listenedSeconds: ['min'] });
      expect(await fields({ ...valid, positionSeconds: 1.5 })).toEqual({ positionSeconds: ['isInt'] });
      expect(await fields({ ...valid, day: '2026-13-40' })).toEqual({ day: ['isDay'] });
      expect(Object.keys(await fields({}))).toEqual(
        expect.arrayContaining(['positionSeconds', 'durationSeconds', 'listenedSeconds', 'day']),
      );

      const old = await agent
        .put(route)
        .send({ ...valid, day: '2020-01-01' })
        .expect(422);
      expect(old.body.code).toBe('day_out_of_range');
      await agent
        .put(`${API}/podcasts/progress/0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b`)
        .send(valid)
        .expect(404);
      expect((await report(episodes[0]!.id)).daySeconds).toBe(0);
    });
  });

  describe('isolation between two users', () => {
    it('keeps follows, queue, progress and listening time to their owner', async () => {
      const [first, second] = episodes as [Episode, Episode];
      await agent.put(`${API}/podcasts/follows/${show.id}`).expect(200);
      await putQueue([first.id, second.id]);
      await report(first.id, { positionSeconds: 500, durationSeconds: 1800, listenedSeconds: 300 });
      const ownerId = userId;

      const other = await signUp(test);
      const read = async <T>(route: string) =>
        (await other.agent.get(`${API}/podcasts/${route}`).expect(200)).body as T;
      expect(await read<Show[]>('follows')).toEqual([]);
      expect(await read<Episode[]>('queue')).toEqual([]);
      expect(await read<Episode[]>('continue')).toEqual([]);
      const seen = await read<ShowPage>(`shows/${show.id}`);
      expect(seen.show.followed).toBe(false);
      expect(seen.episodes.every((episode) => episode.progress === null && !episode.queued)).toBe(true);

      // What the other user does to the same episode is theirs alone.
      const theirs = await other.agent
        .put(`${API}/podcasts/progress/${first.id}`)
        .send({ positionSeconds: 30, durationSeconds: 1800, listenedSeconds: 30, day })
        .expect(200);
      expect((theirs.body as Listening).daySeconds).toBe(30);
      expect((await get<Episode[]>('continue'))[0]?.progress?.positionSeconds).toBe(500);
      expect((await report(first.id, { positionSeconds: 500 })).daySeconds).toBe(300);

      // And through SQL, as the runtime role acting as the other user.
      await asRuntimeRole(other.me.id, async (client) => {
        for (const table of ['podcast_follows', 'queue_items', 'listening_days']) {
          const rows = await client.query(`SELECT 1 FROM ${table} WHERE user_id = $1`, [ownerId]);
          expect(rows.rowCount).toBe(0);
        }
        const progress = await client.query('SELECT user_id FROM listening_progress');
        expect(progress.rows).toEqual([{ user_id: other.me.id }]);
        await expect(
          client.query('INSERT INTO podcast_follows (user_id, show_id) VALUES ($1, $2)', [ownerId, show.id]),
        ).rejects.toThrow(/row-level security/);
      });
      await asRuntimeRole(other.me.id, async (client) => {
        const updated = await client.query('UPDATE listening_days SET seconds = 0 WHERE user_id = $1', [
          ownerId,
        ]);
        expect(updated.rowCount).toBe(0);
        const removed = await client.query('DELETE FROM queue_items WHERE user_id = $1', [ownerId]);
        expect(removed.rowCount).toBe(0);
      });
      await asRuntimeRole(null, async (client) => {
        expect((await client.query('SELECT 1 FROM podcast_follows')).rowCount).toBe(0);
        expect((await client.query('SELECT 1 FROM listening_progress')).rowCount).toBe(0);
      });
    });
  });
});
