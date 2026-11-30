import type TestAgent from 'supertest/lib/agent';
import { FeedRefreshJob } from '../src/modules/learn/catalog/feed-refresh.job';
import { API, asOwner, browser, signUp } from './support/app';
import type { Episode, LearnTestApp, Show, ShowPage } from './support/learn';
import { DAILY_STOIC_FEED, MEL_ROBBINS_FEED, createLearnTestApp } from './support/learn';

describe('learn: catalog', () => {
  let test: LearnTestApp;
  let agent: TestAgent;

  const search = async (query: string) =>
    (await agent.get(`${API}/podcasts/search?${query}`).expect(200)).body as Show[];
  const page = async (showId: string, cursor?: string) =>
    (await agent.get(`${API}/podcasts/shows/${showId}${cursor ? `?cursor=${cursor}` : ''}`).expect(200))
      .body as ShowPage;
  const stoic = async () =>
    (await search('q=stoic')).find((show) => show.title === 'The Daily Stoic') as Show;
  const makeStale = (showId: string) =>
    asOwner(`UPDATE podcast_shows SET episodes_fetched_at = now() - interval '4 hours' WHERE id = $1`, [
      showId,
    ]);

  beforeAll(async () => {
    test = await createLearnTestApp();
    // The catalog is shared and outlives a run: start from an empty one so "first read" means it.
    await asOwner('TRUNCATE podcast_shows CASCADE');
    agent = (await signUp(test)).agent;
  });

  afterAll(async () => {
    await test.close();
  });

  beforeEach(() => {
    test.http.restore();
  });

  describe('topics and search', () => {
    it('lists the curated topics', async () => {
      const topics = (await agent.get(`${API}/podcasts/genres`).expect(200)).body as Array<{
        key: string;
        name: string;
      }>;
      expect(topics).toHaveLength(12);
      expect(topics[0]).toEqual({ key: 'self-improvement', name: 'Self-improvement' });
      expect(topics.map((topic) => topic.key)).toEqual(
        expect.arrayContaining(['investing', 'mental-health', 'philosophy', 'spirituality', 'relationships']),
      );
    });

    it('searches the directory by words and stores what it finds', async () => {
      const shows = await search('q=stoic');
      expect(shows).toHaveLength(8);
      expect(shows[0]).toMatchObject({
        itunesId: 1430315931,
        title: 'The Daily Stoic',
        author: 'Daily Stoic | Backyard Ventures',
        topics: ['business', 'education'],
        description: '',
        followed: false,
      });
      expect(shows[0]?.artworkUrl).toMatch(/^https:\/\/.+600x600bb\.jpg$/);
      expect(shows[0]?.id).toMatch(/^[0-9a-f-]{36}$/);
      // The feed URL is how the server reads episodes; the client has no use for it.
      expect(shows[0]).not.toHaveProperty('feedUrl');
      expect(test.http.requests.at(-1)).toContain('term=stoic');
      expect(test.http.requests.at(-1)).toContain('country=us');
    });

    it('answers a repeated search from memory, with the same ids', async () => {
      const first = await search('q=stoic');
      const before = test.http.requests.length;
      const second = await search('q=Stoic');
      expect(test.http.requests).toHaveLength(before);
      expect(second.map((show) => show.id)).toEqual(first.map((show) => show.id));
    });

    it('lists the most listened shows of a topic, in chart order', async () => {
      const shows = await search('genre=self-improvement');
      expect(shows.slice(0, 3).map((show) => show.title)).toEqual([
        'The Mel Robbins Podcast',
        'IMO with Michelle Obama and Craig Robinson',
        'The Rich Roll Podcast',
      ]);
      expect(shows[0]?.topics).toContain('self-improvement');
      expect(test.http.requestsTo('/us/rss/toppodcasts/limit=30/genre=1500/json')).toBe(1);
      expect(test.http.requestsTo('/lookup?')).toBe(1);
    });

    it('filters a search by topic', async () => {
      const shows = await search('q=stoic&genre=philosophy');
      expect(shows.length).toBeGreaterThan(0);
      expect(shows.length).toBeLessThan(8);
      for (const show of shows) expect(show.topics).toContain('philosophy');
    });

    it('is an empty list when the directory finds nothing', async () => {
      expect(await search('q=zzzzqqq')).toEqual([]);
    });

    it('asks the Brazilian storefront for someone who reads Portuguese', async () => {
      const other = browser(test.app);
      await other
        .post(`${API}/auth/demo`)
        .send({ timezone: 'America/Sao_Paulo', locale: 'pt-BR' })
        .expect(201);
      await other.get(`${API}/podcasts/search?q=estoicismo`).expect(200);
      expect(test.http.requests.at(-1)).toContain('country=br');
      // The demo follows shows of its own; it leaves so the later tests count only what they follow.
      await other.delete(`${API}/me`).expect(204);
    });

    it('needs words or a topic', async () => {
      const none = await agent.get(`${API}/podcasts/search`).expect(422);
      expect(none.body).toMatchObject({ code: 'validation_failed', fields: { q: ['required'] } });
      const short = await agent.get(`${API}/podcasts/search?q=a`).expect(422);
      expect(short.body.fields).toEqual({ q: ['minLength'] });
      const long = await agent.get(`${API}/podcasts/search?q=${'a'.repeat(81)}`).expect(422);
      expect(long.body.fields).toEqual({ q: ['maxLength'] });
      const unknown = await agent.get(`${API}/podcasts/search?genre=true-crime`).expect(422);
      expect(unknown.body.fields).toEqual({ genre: ['isIn'] });
    });

    it('says so when the directory does not answer', async () => {
      test.http.fail('directory');
      const response = await agent.get(`${API}/podcasts/search?q=never+asked+before`).expect(503);
      expect(response.body).toMatchObject({ code: 'catalog_unavailable', status: 503 });
      expect(response.headers['content-type']).toContain('application/problem+json');
    });

    it('is for signed-in people', async () => {
      const anonymous = browser(test.app);
      for (const route of ['genres', 'search?q=stoic', 'follows', 'queue', 'continue']) {
        const response = await anonymous.get(`${API}/podcasts/${route}`).expect(401);
        expect(response.body.code).toBe('unauthenticated');
      }
    });
  });

  describe('a show and its episodes', () => {
    it('reads the feed on first open and pages through the episodes, newest first', async () => {
      const show = await stoic();
      const first = await page(show.id);
      expect(first.stale).toBe(false);
      expect(first.show.description).toMatch(/^For centuries, all sorts of people/);
      expect(first.show.description).not.toMatch(/<\w/);
      expect(first.episodes).toHaveLength(20);
      expect(first.nextCursor).toEqual(expect.any(String));

      const [newest] = first.episodes as [Episode];
      expect(newest).toMatchObject({
        showId: show.id,
        showTitle: 'The Daily Stoic',
        showArtworkUrl: show.artworkUrl,
        durationSeconds: 492,
        publishedAt: '2026-11-30T08:00:00.000Z',
        progress: null,
        queued: false,
      });
      expect(newest.title).toMatch(/^If You’ve Been Blessed/);
      expect(newest.audioUrl).toMatch(/^https:\/\/sphinx\.acast\.com\//);
      expect(newest.description).not.toMatch(/<\w/);
      expect(newest.description.length).toBeLessThanOrEqual(2000);

      const second = await page(show.id, first.nextCursor as string);
      expect(second.episodes).toHaveLength(5);
      expect(second.nextCursor).toBeNull();
      const all = [...first.episodes, ...second.episodes];
      expect(new Set(all.map((episode) => episode.id)).size).toBe(25);
      const dates = all.map((episode) => episode.publishedAt as string);
      expect([...dates].sort().reverse()).toEqual(dates);
    });

    it('does not ask the publisher again while the episodes are fresh', async () => {
      const show = await stoic();
      await page(show.id);
      const before = test.http.requestsTo(DAILY_STOIC_FEED);
      await page(show.id);
      const { nextCursor } = await page(show.id);
      await page(show.id, nextCursor as string);
      expect(test.http.requestsTo(DAILY_STOIC_FEED)).toBe(before);
    });

    it('refreshes after the freshness window: new episodes appear, known ones keep their id', async () => {
      const show = await stoic();
      const before = await page(show.id);
      const original = test.http.feed(DAILY_STOIC_FEED);
      const extra = `<item><title>Brand New Episode</title><guid>brand-new</guid>
        <pubDate>Tue, 01 Dec 2026 08:00:00 GMT</pubDate><itunes:duration>12:30</itunes:duration>
        <enclosure url="https://cdn.example.com/new.mp3" type="audio/mpeg"/></item>`;
      test.http.serve(DAILY_STOIC_FEED, original.replace('<item>', `${extra}<item>`));
      try {
        await makeStale(show.id);
        const after = await page(show.id);
        expect(after.stale).toBe(false);
        expect(after.episodes[0]).toMatchObject({ title: 'Brand New Episode', durationSeconds: 750 });
        expect(after.episodes[1]?.id).toBe(before.episodes[0]?.id);
      } finally {
        test.http.serve(DAILY_STOIC_FEED, original);
      }
    });

    it('serves what it has, marked stale, when the feed stops answering', async () => {
      const show = await stoic();
      await page(show.id);
      await makeStale(show.id);
      test.http.fail(DAILY_STOIC_FEED);
      const stale = await page(show.id);
      expect(stale.stale).toBe(true);
      expect(stale.episodes).toHaveLength(20);
    });

    it('answers 502 feed_unavailable for a show that was never read and has a dead feed', async () => {
      const dead = (await search('q=stoic')).find((show) => show.title === 'Stoic Coffee Break') as Show;
      const response = await agent.get(`${API}/podcasts/shows/${dead.id}`).expect(502);
      expect(response.body).toMatchObject({ code: 'feed_unavailable', status: 502 });
    });

    it('refuses a feed that is not a feed', async () => {
      const show = (await search('q=stoic')).find((item) => item.title === 'Stoic Lessons') as Show;
      test.http.serve('https://feeds.megaphone.fm/ASAHO8443425441', '<html><body>Moved</body></html>');
      const response = await agent.get(`${API}/podcasts/shows/${show.id}`).expect(502);
      expect(response.body.code).toBe('feed_unavailable');
    });

    it('answers 404 for a show that does not exist and 422 for a cursor it did not issue', async () => {
      await agent.get(`${API}/podcasts/shows/0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b`).expect(404);
      await agent.get(`${API}/podcasts/shows/not-an-id`).expect(404);
      const show = await stoic();
      const response = await agent.get(`${API}/podcasts/shows/${show.id}?cursor=garbage`).expect(422);
      expect(response.body.fields).toEqual({ cursor: ['invalid'] });
    });
  });

  describe('scheduled refresh of followed shows', () => {
    it('refreshes the stale feeds of shows somebody follows, and only those', async () => {
      const followed = (await search('genre=self-improvement'))[0] as Show;
      const unfollowed = await stoic();
      await page(unfollowed.id);
      await agent.put(`${API}/podcasts/follows/${followed.id}`).expect(200);
      await makeStale(unfollowed.id);
      const stoicReads = test.http.requestsTo(DAILY_STOIC_FEED);

      const job = test.app.get(FeedRefreshJob);
      expect(await job.refreshStale()).toEqual({ refreshed: 1, failed: 0 });
      expect(test.http.requestsTo(MEL_ROBBINS_FEED)).toBe(1);
      expect(test.http.requestsTo(DAILY_STOIC_FEED)).toBe(stoicReads);

      // Fresh now: a second run has nothing to do, and opening the show does not fetch again.
      expect(await job.refreshStale()).toEqual({ refreshed: 0, failed: 0 });
      const opened = await page(followed.id);
      expect(opened.episodes).toHaveLength(20);
      expect(opened.episodes[0]?.showTitle).toBe('The Mel Robbins Podcast');
      expect(test.http.requestsTo(MEL_ROBBINS_FEED)).toBe(1);
    });

    it('stamps a dead feed so it waits for the next window instead of being retried every run', async () => {
      const followed = (await search('genre=self-improvement'))[0] as Show;
      await makeStale(followed.id);
      test.http.fail(MEL_ROBBINS_FEED);
      const job = test.app.get(FeedRefreshJob);
      expect(await job.refreshStale()).toEqual({ refreshed: 0, failed: 1 });
      expect(await job.refreshStale()).toEqual({ refreshed: 0, failed: 0 });
      // The episodes of the last good read are still there.
      expect((await page(followed.id)).episodes).toHaveLength(20);
    });

    it('counts followers on the catalog row, through follows, unfollows and deleted accounts', async () => {
      const show = await stoic();
      const count = async () =>
        (
          await asOwner<{ follower_count: number }>(
            'SELECT follower_count FROM podcast_shows WHERE id = $1',
            [show.id],
          )
        )[0]?.follower_count;
      const start = (await count()) as number;

      const other = await signUp(test);
      await agent.put(`${API}/podcasts/follows/${show.id}`).expect(200);
      await agent.put(`${API}/podcasts/follows/${show.id}`).expect(200);
      await other.agent.put(`${API}/podcasts/follows/${show.id}`).expect(200);
      expect(await count()).toBe(start + 2);

      await agent.delete(`${API}/podcasts/follows/${show.id}`).expect(204);
      await agent.delete(`${API}/podcasts/follows/${show.id}`).expect(204);
      expect(await count()).toBe(start + 1);

      await other.agent.delete(`${API}/me`).expect(204);
      expect(await count()).toBe(start);
    });
  });
});
