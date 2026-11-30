import type { ListeningProgress, ListeningProgressInput } from '@ascend/contracts';
import { describe, expect, it } from 'vitest';
import { ProgressReporter, type Playhead } from './reporter';

interface Sent {
  episodeId: string;
  body: ListeningProgressInput;
  key: string;
}

function setup() {
  const sent: Sent[] = [];
  const saved: ListeningProgress[] = [];
  let failWith: unknown = null;
  let keys = 0;
  const reporter = new ProgressReporter({
    send: (episodeId, body, key) => {
      sent.push({ episodeId, body, key });
      if (failWith) return Promise.reject(failWith);
      return Promise.resolve({
        episodeId,
        positionSeconds: body.positionSeconds,
        durationSeconds: body.durationSeconds,
        completed: false,
        day: body.day,
        daySeconds: body.listenedSeconds,
        learnHabit: null,
        progress: { xp: 0, level: 1, title: 'Recruit', levelXp: 0, levelSize: 500, fraction: 0 },
      });
    },
    day: () => '2026-11-30',
    newKey: () => `key-${(keys += 1)}`,
    isTransient: (error) => error === 'offline',
    onSaved: (result) => saved.push(result),
  });
  /** Plays for `seconds` of wall clock, ticking four times a second like a media element. */
  let now = 0;
  const play = (seconds: number) => {
    reporter.tick(now, true);
    for (let i = 0; i < seconds * 4; i += 1) {
      now += 250;
      reporter.tick(now, true);
    }
    reporter.tick(now, false);
  };
  return { reporter, sent, saved, play, fail: (error: unknown) => (failWith = error) };
}

const at = (positionSeconds: number, episodeId = 'ep-1'): Playhead => ({
  episodeId,
  positionSeconds,
  durationSeconds: 1800,
});

describe('ProgressReporter', () => {
  it('reports the position and the seconds actually played', async () => {
    const { reporter, sent, saved, play } = setup();
    play(15);
    await reporter.flush(at(115.7));
    expect(sent).toEqual([
      {
        episodeId: 'ep-1',
        body: { positionSeconds: 115, durationSeconds: 1800, listenedSeconds: 15, day: '2026-11-30' },
        key: 'key-1',
      },
    ]);
    expect(saved).toHaveLength(1);
    expect(reporter.pendingSeconds).toBe(0);
  });

  it('counts nothing for a seek: the playhead jumps, the clock does not', async () => {
    const { reporter, sent, play } = setup();
    play(2);
    await reporter.flush(at(1500));
    expect(sent[0]?.body).toMatchObject({ positionSeconds: 1500, listenedSeconds: 2 });
  });

  it('saves a new position even when nothing was played, and stays quiet without news', async () => {
    const { reporter, sent } = setup();
    await reporter.flush(at(300));
    await reporter.flush(at(300));
    await reporter.flush(at(300.4));
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body.listenedSeconds).toBe(0);
    await reporter.flush(at(420));
    expect(sent).toHaveLength(2);
  });

  it('reports again when the episode changes at the same position', async () => {
    const { reporter, sent } = setup();
    await reporter.flush(at(0, 'ep-1'));
    await reporter.flush(at(0, 'ep-2'));
    expect(sent.map((item) => item.episodeId)).toEqual(['ep-1', 'ep-2']);
  });

  it('keeps an undelivered report and sends it again first, with the same key and body', async () => {
    const { reporter, sent, saved, play, fail } = setup();
    play(15);
    fail('offline');
    await reporter.flush(at(100));
    play(15);
    await reporter.flush(at(115));
    // Both attempts are the first report; the newer seconds wait in the clock.
    expect(sent.map((item) => item.key)).toEqual(['key-1', 'key-1']);
    expect(sent[1]?.body).toEqual(sent[0]?.body);
    expect(reporter.pendingSeconds).toBe(15);
    expect(saved).toHaveLength(0);

    fail(null);
    await reporter.flush(at(130));
    expect(sent.map((item) => item.key)).toEqual(['key-1', 'key-1', 'key-1', 'key-2']);
    expect(sent[3]?.body).toMatchObject({ positionSeconds: 130, listenedSeconds: 15 });
    expect(saved).toHaveLength(2);
    // Thirty seconds were played and thirty were credited, once each.
    expect(saved.reduce((total, result) => total + result.daySeconds, 0)).toBe(30);
  });

  it('delivers what is pending even when nothing is playing any more', async () => {
    const { reporter, sent, play, fail } = setup();
    play(10);
    fail('offline');
    await reporter.flush(at(50));
    fail(null);
    await reporter.flush(null);
    expect(sent).toHaveLength(2);
    expect(sent[1]?.key).toBe('key-1');
  });

  it('drops a report the server refuses for good', async () => {
    const { reporter, sent, play, fail } = setup();
    play(10);
    fail('gone');
    await reporter.flush(at(50));
    fail(null);
    play(5);
    await reporter.flush(at(55));
    expect(sent.map((item) => item.key)).toEqual(['key-1', 'key-2']);
    expect(sent[1]?.body.listenedSeconds).toBe(5);
  });

  it('never claims more than a report may carry; the rest goes in the next one', async () => {
    const { reporter, sent, play } = setup();
    play(700);
    await reporter.flush(at(700));
    await reporter.flush(at(701));
    expect(sent.map((item) => item.body.listenedSeconds)).toEqual([600, 100]);
  });

  it('sends reports one at a time, in the order they were asked for', async () => {
    const { reporter, sent, play } = setup();
    play(5);
    const first = reporter.flush(at(10));
    play(5);
    const second = reporter.flush(at(20));
    await Promise.all([first, second]);
    expect(sent.map((item) => item.body.positionSeconds)).toEqual([10, 20]);
    // The clock is read when a report goes out, so the first one takes everything played so far.
    expect(sent.map((item) => item.body.listenedSeconds)).toEqual([10, 0]);
  });

  it('forgets what was not delivered when the session ends', async () => {
    const { reporter, sent, play, fail } = setup();
    play(10);
    fail('offline');
    await reporter.flush(at(50));
    play(10);
    reporter.reset();
    fail(null);
    await reporter.flush(null);
    expect(sent).toHaveLength(1);
    expect(reporter.pendingSeconds).toBe(0);
  });

  it('reads an unknown duration as zero', async () => {
    const { reporter, sent } = setup();
    await reporter.flush({ episodeId: 'ep-1', positionSeconds: 12, durationSeconds: Number.NaN });
    await reporter.flush({
      episodeId: 'ep-1',
      positionSeconds: 13,
      durationSeconds: Number.POSITIVE_INFINITY,
    });
    expect(sent.map((item) => item.body.durationSeconds)).toEqual([0, 0]);
  });
});
