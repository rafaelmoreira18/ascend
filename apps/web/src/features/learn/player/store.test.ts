import type { ListeningProgress, PodcastEpisode } from '@ascend/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@/api/queryClient';
import { learnKeys } from '../api';
import { playerEnv, resetPlayerForTests, usePlayer } from './store';

/** The slice of a media element the player uses, driven by the test instead of by a decoder. */
class FakeAudio extends EventTarget {
  src = '';
  preload = '';
  currentTime = 0;
  duration = Number.NaN;
  paused = true;
  ended = false;
  seeking = false;
  readyState = 0;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  error: { code: number } | null = null;
  playResult: Promise<void> = Promise.resolve();

  play(): Promise<void> {
    this.paused = false;
    this.ended = false;
    return this.playResult;
  }
  pause(): void {
    if (this.paused) return;
    this.paused = true;
    this.emit('pause');
  }
  load(): void {
    this.currentTime = 0;
    this.readyState = 0;
  }
  removeAttribute(): void {
    this.src = '';
  }
  emit(type: string): void {
    this.dispatchEvent(new Event(type));
  }
  /** The media arrived: the element knows its length and can seek. */
  ready(duration: number): void {
    this.duration = duration;
    this.readyState = 4;
    this.emit('loadedmetadata');
    this.emit('playing');
  }
}

const episode = (id: string, overrides: Partial<PodcastEpisode> = {}): PodcastEpisode => ({
  id,
  showId: 'show-1',
  showTitle: 'The Show',
  showArtworkUrl: 'https://img.example.com/600x600bb.jpg',
  title: `Episode ${id}`,
  description: '',
  publishedAt: null,
  durationSeconds: 1800,
  audioUrl: `https://cdn.example.com/${id}.mp3`,
  artworkUrl: null,
  progress: null,
  queued: false,
  ...overrides,
});

describe('player store', () => {
  let audio: FakeAudio;
  let clock: number;
  let reports: Array<{ url: string; body: Record<string, unknown> }>;

  /** Plays `seconds` of wall clock, moving the playhead with it. */
  const playFor = (seconds: number) => {
    for (let i = 0; i < seconds * 4; i += 1) {
      clock += 250;
      audio.currentTime += 0.25;
      audio.emit('timeupdate');
    }
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    localStorage.clear();
    queryClient.clear();
    resetPlayerForTests();
    audio = new FakeAudio();
    clock = 1_000;
    reports = [];
    playerEnv.createAudio = () => audio as unknown as HTMLAudioElement;
    playerEnv.now = () => clock;
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init: RequestInit) => {
        const body = JSON.parse(init.body as string) as Record<string, number | string>;
        reports.push({ url, body });
        const answer: ListeningProgress = {
          episodeId: url.split('/').at(-1) as string,
          positionSeconds: body.positionSeconds as number,
          durationSeconds: body.durationSeconds as number,
          completed: false,
          day: body.day as string,
          daySeconds: body.listenedSeconds as number,
          learnHabit: null,
          progress: { xp: 0, level: 1, title: 'Recruit', levelXp: 0, levelSize: 500, fraction: 0 },
        };
        return Promise.resolve(new Response(JSON.stringify(answer), { status: 200 }));
      }),
    );
    usePlayer.getState().attach('user-1', 'America/Sao_Paulo');
  });

  afterEach(async () => {
    usePlayer.getState().detach();
    await settle();
    vi.unstubAllGlobals();
  });

  it('loads an episode and starts it from the beginning', () => {
    usePlayer.getState().play(episode('a'));
    expect(audio.src).toBe('https://cdn.example.com/a.mp3');
    expect(usePlayer.getState()).toMatchObject({ status: 'loading', position: 0, duration: 1800 });
    expect(usePlayer.getState().track).toMatchObject({
      episodeId: 'a',
      title: 'Episode a',
      showTitle: 'The Show',
    });
    audio.ready(1795);
    expect(usePlayer.getState()).toMatchObject({ status: 'playing', duration: 1795 });
    expect(audio.currentTime).toBe(0);
  });

  it('resumes where the user stopped, once the element can seek', () => {
    const progress = { positionSeconds: 734, durationSeconds: 1800, completed: false, updatedAt: '' };
    usePlayer.getState().play(episode('a', { progress }));
    expect(usePlayer.getState().position).toBe(734);
    expect(audio.currentTime).toBe(0);
    audio.ready(1800);
    expect(audio.currentTime).toBe(734);
  });

  it('starts over an episode that was finished', () => {
    const progress = { positionSeconds: 1790, durationSeconds: 1800, completed: true, updatedAt: '' };
    usePlayer.getState().play(episode('a', { progress }));
    audio.ready(1800);
    expect(audio.currentTime).toBe(0);
  });

  it('never reports position 0 while the jump to the saved position is still pending', async () => {
    const progress = { positionSeconds: 734, durationSeconds: 1800, completed: false, updatedAt: '' };
    usePlayer.getState().play(episode('a', { progress }));
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('pagehide'));
    await settle();
    expect(reports.every((report) => report.body.positionSeconds === 734)).toBe(true);
  });

  it('saves the position and the seconds really played when it pauses', async () => {
    usePlayer.getState().play(episode('a'));
    audio.ready(1800);
    playFor(20);
    usePlayer.getState().toggle();
    await settle();
    expect(usePlayer.getState().status).toBe('paused');
    expect(reports).toHaveLength(1);
    expect(reports[0]?.url).toBe('/api/v1/podcasts/progress/a');
    expect(reports[0]?.body).toMatchObject({
      positionSeconds: 20,
      durationSeconds: 1800,
      listenedSeconds: 20,
    });
    expect(reports[0]?.body.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('counts listening by the clock, not by the playhead: seeking adds nothing', async () => {
    usePlayer.getState().play(episode('a'));
    audio.ready(1800);
    playFor(4);
    audio.seeking = true;
    usePlayer.getState().seek(1500);
    audio.emit('seeking');
    clock += 3_000;
    audio.seeking = false;
    audio.emit('timeupdate');
    playFor(6);
    usePlayer.getState().toggle();
    await settle();
    const listened = reports.reduce((total, report) => total + (report.body.listenedSeconds as number), 0);
    expect(listened).toBe(10);
    expect(reports.at(-1)?.body.positionSeconds).toBe(1506);
  });

  it('skips back 15 and forward 30 inside the episode', () => {
    usePlayer.getState().play(episode('a'));
    audio.ready(1800);
    audio.currentTime = 100;
    usePlayer.getState().skip(30);
    expect(audio.currentTime).toBe(130);
    usePlayer.getState().skip(-15);
    expect(audio.currentTime).toBe(115);
    audio.currentTime = 5;
    usePlayer.getState().skip(-15);
    expect(audio.currentTime).toBe(0);
    audio.currentTime = 1790;
    usePlayer.getState().skip(30);
    expect(audio.currentTime).toBe(1800);
  });

  it('keeps the speed across episodes', () => {
    usePlayer.getState().setRate(1.5);
    usePlayer.getState().play(episode('a'));
    expect(audio.playbackRate).toBe(1.5);
    usePlayer.getState().play(episode('b'));
    expect(audio.playbackRate).toBe(1.5);
    expect(audio.defaultPlaybackRate).toBe(1.5);
  });

  it('plays the next episode of the queue when one ends, saving the finished one first', async () => {
    queryClient.setQueryData(learnKeys.queue, [episode('a'), episode('b')]);
    usePlayer.getState().play(episode('a'));
    audio.ready(1800);
    audio.currentTime = 1800;
    audio.ended = true;
    audio.paused = true;
    audio.emit('ended');
    await settle();
    expect(reports[0]).toMatchObject({ url: '/api/v1/podcasts/progress/a', body: { positionSeconds: 1800 } });
    expect(usePlayer.getState().track?.episodeId).toBe('b');
    expect(audio.src).toBe('https://cdn.example.com/b.mp3');
  });

  it('stays at the end when the queue is empty, and plays again from the start on demand', async () => {
    queryClient.setQueryData(learnKeys.queue, []);
    usePlayer.getState().play(episode('a'));
    audio.ready(1800);
    audio.currentTime = 1800;
    audio.ended = true;
    audio.paused = true;
    audio.emit('ended');
    await settle();
    expect(usePlayer.getState()).toMatchObject({ status: 'ended', position: 1800 });
    usePlayer.getState().toggle();
    expect(audio.currentTime).toBe(0);
    expect(audio.paused).toBe(false);
  });

  it('does not move on when the sleep timer waits for the end of the episode', async () => {
    queryClient.setQueryData(learnKeys.queue, [episode('b')]);
    usePlayer.getState().play(episode('a'));
    audio.ready(1800);
    usePlayer.getState().setSleep('end');
    audio.ended = true;
    audio.paused = true;
    audio.emit('ended');
    await settle();
    expect(usePlayer.getState().track?.episodeId).toBe('a');
    expect(usePlayer.getState().sleep.choice).toBe(0);
  });

  it('pauses when the sleep timer runs out', () => {
    vi.useFakeTimers();
    try {
      usePlayer.getState().play(episode('a'));
      audio.ready(1800);
      usePlayer.getState().setSleep(15);
      expect(usePlayer.getState().sleep.endsAt).toBeGreaterThan(Date.now());
      vi.advanceTimersByTime(15 * 60_000);
      expect(audio.paused).toBe(true);
      expect(usePlayer.getState().sleep).toEqual({ choice: 0, endsAt: null });
    } finally {
      vi.useRealTimers();
    }
  });

  it('says why when the audio cannot be played, and tries again on demand', () => {
    usePlayer.getState().play(episode('a'));
    audio.ready(1800);
    audio.currentTime = 300;
    audio.emit('timeupdate');
    audio.error = { code: 4 };
    audio.emit('error');
    expect(usePlayer.getState()).toMatchObject({ status: 'error', error: 'unavailable', position: 300 });

    audio.error = { code: 3 };
    audio.emit('error');
    expect(usePlayer.getState().error).toBe('unsupported');

    usePlayer.getState().toggle();
    expect(usePlayer.getState()).toMatchObject({ status: 'loading', error: null, position: 300 });
    audio.ready(1800);
    expect(audio.currentTime).toBe(300);
  });

  it('blames the connection when the device is offline, and resumes when it is back', () => {
    usePlayer.getState().play(episode('a'));
    audio.ready(1800);
    audio.currentTime = 120;
    audio.emit('timeupdate');
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    audio.error = { code: 2 };
    audio.emit('error');
    expect(usePlayer.getState().error).toBe('offline');
    online.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    expect(usePlayer.getState()).toMatchObject({ status: 'loading', error: null });
    audio.ready(1800);
    expect(audio.currentTime).toBe(120);
  });

  it('stays paused, without an error, when the browser refuses to start without a tap', async () => {
    audio.playResult = Promise.reject(new DOMException('needs a gesture', 'NotAllowedError'));
    usePlayer.getState().play(episode('a'));
    await settle();
    expect(usePlayer.getState()).toMatchObject({ status: 'paused', error: null });
  });

  it('comes back after a reload with the episode loaded, paused, where it was', async () => {
    usePlayer.getState().play(episode('a'));
    audio.ready(1800);
    playFor(40);
    usePlayer.getState().setRate(1.25);
    usePlayer.getState().toggle();
    await settle();

    usePlayer.getState().detach();
    expect(usePlayer.getState().track).toBeNull();
    resetPlayerForTests();
    audio = new FakeAudio();
    usePlayer.getState().attach('user-1', 'America/Sao_Paulo');
    expect(usePlayer.getState()).toMatchObject({ status: 'paused', position: 40, rate: 1.25 });
    expect(usePlayer.getState().track?.episodeId).toBe('a');
    expect(audio.src).toBe('');

    usePlayer.getState().toggle();
    expect(audio.src).toBe('https://cdn.example.com/a.mp3');
    audio.ready(1800);
    expect(audio.currentTime).toBe(40);
  });

  it('shows nothing of one account to another on the same device', async () => {
    usePlayer.getState().play(episode('a'));
    audio.ready(1800);
    usePlayer.getState().toggle();
    await settle();
    usePlayer.getState().detach();
    usePlayer.getState().attach('user-2', 'UTC');
    expect(usePlayer.getState().track).toBeNull();
  });

  it('closing stops the sound and forgets the episode', async () => {
    usePlayer.getState().play(episode('a'));
    audio.ready(1800);
    playFor(5);
    usePlayer.getState().close();
    await settle();
    expect(usePlayer.getState().track).toBeNull();
    expect(audio.src).toBe('');
    expect(reports.at(-1)?.body).toMatchObject({ positionSeconds: 5, listenedSeconds: 5 });
    usePlayer.getState().detach();
    usePlayer.getState().attach('user-1', 'UTC');
    expect(usePlayer.getState().track).toBeNull();
  });
});
