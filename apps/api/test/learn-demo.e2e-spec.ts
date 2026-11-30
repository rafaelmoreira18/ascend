import { API, asOwner, asRuntimeRole, startDemo } from './support/app';
import type { Episode, LearnTestApp, Show, ShowPage } from './support/learn';
import { createLearnTestApp } from './support/learn';

describe('learn: demo account', () => {
  let test: LearnTestApp;

  beforeAll(async () => {
    test = await createLearnTestApp();
    // An empty catalog: the demo has to bring its own shows.
    await asOwner('TRUNCATE podcast_shows CASCADE');
  });

  afterAll(async () => {
    await test.close();
  });

  it('opens with shows followed, an episode half listened, a queue and days of listening', async () => {
    const requests = test.http.requests.length;
    const demo = await startDemo(test);
    // Creating a demo never waits for the outside world.
    expect(test.http.requests).toHaveLength(requests);
    const read = async <T>(route: string) =>
      (await demo.agent.get(`${API}/podcasts/${route}`).expect(200)).body as T;

    const follows = await read<Show[]>('follows');
    expect(follows.map((item) => item.title).sort()).toEqual([
      'HBR IdeaCast',
      'Hidden Brain',
      'Huberman Lab',
      'The Daily Stoic',
    ]);
    expect(new Set(follows.flatMap((item) => item.topics)).size).toBeGreaterThanOrEqual(4);
    expect(follows.every((item) => item.followed && item.description.length > 40 && item.artworkUrl)).toBe(
      true,
    );

    const resume = await read<Episode[]>('continue');
    expect(resume).toHaveLength(2);
    expect(resume[0]).toMatchObject({ showTitle: 'Hidden Brain' });
    const half = resume[0]?.progress as NonNullable<Episode['progress']>;
    expect(half.positionSeconds / half.durationSeconds).toBeGreaterThan(0.4);
    expect(half.positionSeconds / half.durationSeconds).toBeLessThan(0.55);

    const queue = await read<Episode[]>('queue');
    expect(queue).toHaveLength(3);
    expect(queue.every((episode) => episode.queued && /^https?:\/\//.test(episode.audioUrl))).toBe(true);

    // Listening time tells the same story as the logs of the learn habit.
    const rows = await asRuntimeRole(demo.me.id, async (client) =>
      client.query<{ days: number; mismatched: number }>(
        `SELECT count(*)::int AS days,
                count(*) FILTER (WHERE d.seconds / 60 <> l.value)::int AS mismatched
         FROM listening_days d
         JOIN habits h ON h.system_key = 'learn'
         JOIN habit_logs l ON l.habit_id = h.id AND l.day = d.day`,
      ),
    );
    expect(rows.rows[0]?.days).toBeGreaterThanOrEqual(5);
    expect(rows.rows[0]?.mismatched).toBe(0);

    // A seeded show opens from the catalog even when its publisher is unreachable.
    const hidden = follows.find((item) => item.title === 'Hidden Brain') as Show;
    const opened = await read<ShowPage>(`shows/${hidden.id}`);
    expect(opened.stale).toBe(true);
    expect(opened.episodes).toHaveLength(5);
    expect(opened.episodes.find((episode) => episode.id === resume[0]?.id)?.progress).not.toBeNull();
  });

  it('gives two demo accounts the same catalog rows and separate libraries', async () => {
    const a = await startDemo(test);
    const b = await startDemo(test, 'pt-BR');
    const ids = async (signed: typeof a) =>
      ((await signed.agent.get(`${API}/podcasts/follows`).expect(200)).body as Show[])
        .map((item) => item.id)
        .sort();
    expect(await ids(a)).toEqual(await ids(b));
    const [target] = await ids(a);
    await a.agent.delete(`${API}/podcasts/follows/${target}`).expect(204);
    expect(await ids(a)).toHaveLength(3);
    expect(await ids(b)).toHaveLength(4);
  });
});
