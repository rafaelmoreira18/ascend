import type { PodcastEpisode } from '@ascend/contracts';
import { PROGRESS_REPORT_SECONDS, dayOf } from '@ascend/domain';
import { create } from 'zustand';
import { isApiError } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import { queueQuery, sendProgress } from '../api';
import { nextUp } from '../queue';
import { applySavedProgress } from './effects';
import { bindMediaActions, describeTrack, reportPlayback } from './media-session';
import { readSaved, writeSaved } from './persist';
import { ProgressReporter, type Playhead } from './reporter';
import { startPosition, toTrack, type SleepChoice, type Track } from './track';

export type PlayerStatus = 'paused' | 'loading' | 'playing' | 'ended' | 'error';
/** Why the audio is not playing, in the words of the dictionary (`learn:player.errors.<key>`). */
export type PlayerError = 'offline' | 'unavailable' | 'unsupported';

interface PlayerState {
  track: Track | null;
  status: PlayerStatus;
  error: PlayerError | null;
  position: number;
  duration: number;
  rate: number;
  sleep: { choice: SleepChoice; endsAt: number | null };
  sheetOpen: boolean;
}

interface PlayerActions {
  /** Called when the shell appears: restores what this user was listening to, paused. */
  attach(userId: string, timezone: string): void;
  /** Called when the shell goes away (sign-out, a full-screen flow): saves and goes silent. */
  detach(): void;
  /** Plays an episode from where the user stopped; the one already loaded just resumes. */
  play(episode: PodcastEpisode): void;
  toggle(): void;
  pause(): void;
  seek(seconds: number): void;
  skip(delta: number): void;
  setRate(rate: number): void;
  setSleep(choice: SleepChoice): void;
  /** Plays the next episode of the queue, if there is one. */
  next(): Promise<void>;
  /** Stops and puts the player away. */
  close(): void;
  setSheetOpen(open: boolean): void;
}

/** Replaced by the tests: jsdom has no media engine. */
export const playerEnv = {
  createAudio: (): HTMLAudioElement => new Audio(),
  now: (): number => performance.now(),
};

const initial: PlayerState = {
  track: null,
  status: 'paused',
  error: null,
  position: 0,
  duration: 0,
  rate: 1,
  sleep: { choice: 0, endsAt: null },
  sheetOpen: false,
};

/**
 * The one audio player of the app. It lives outside React: a single `HTMLAudioElement` created on the
 * first play and kept for the life of the page, so navigation never interrupts the sound and the
 * browser keeps treating it as the element the user started (which is what lets the next episode of
 * the queue start by itself, and the lock screen control it).
 *
 * The element is deliberately not given `crossorigin`: podcast hosts rarely send CORS headers, and a
 * plain media element does not need them. The price is that the audio cannot be analysed or cached,
 * which this app does not do.
 */
let audio: HTMLAudioElement | null = null;
/** The element has this track's URL. After a reload the track is known but nothing is loaded yet. */
let loaded = false;
/** Where to jump once the element knows the media: it cannot seek before the metadata arrives. */
let pendingSeek = 0;
let session: { userId: string; timezone: string } | null = null;
let reportTimer: number | undefined;
let sleepTimer: number | undefined;
let saveTimer: number | undefined;

const finite = (value: number): number => (Number.isFinite(value) && value > 0 ? value : 0);

const reporter = new ProgressReporter({
  send: sendProgress,
  day: () => dayOf(new Date(), session?.timezone ?? 'UTC'),
  newKey: () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  isTransient: (error) => isApiError(error) && error.transient,
  onSaved: (result) => {
    // Signed out in the meantime: nothing on screen is this user's any more.
    if (session) applySavedProgress(result);
  },
});

export const usePlayer = create<PlayerState & PlayerActions>((set, get) => {
  const playhead = (): Playhead | null => {
    const { track, position, duration } = get();
    if (!track) return null;
    return {
      episodeId: track.episodeId,
      // Until a pending jump lands the element still reads 0, which must never be saved as the position.
      positionSeconds: loaded && audio && pendingSeek === 0 ? audio.currentTime : position,
      durationSeconds: duration,
    };
  };

  const remember = () => {
    if (!session) return;
    const { track, position, rate } = get();
    writeSaved({ userId: session.userId, track, position, rate });
  };

  const save = () => {
    remember();
    return reporter.flush(playhead());
  };

  /** A change made while paused (a seek) is saved shortly after, once the dragging has settled. */
  const saveSoon = () => {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => void save(), 800);
  };

  const audible = (element: HTMLAudioElement) => !element.paused && !element.seeking && !element.ended;

  const tick = (playing: boolean) => reporter.tick(playerEnv.now(), playing);

  const stopReporting = () => {
    window.clearInterval(reportTimer);
    reportTimer = undefined;
  };

  const clearSleep = () => {
    window.clearTimeout(sleepTimer);
    sleepTimer = undefined;
    set({ sleep: { choice: 0, endsAt: null } });
  };

  const element = (): HTMLAudioElement => {
    if (audio) return audio;
    const created = playerEnv.createAudio();
    created.preload = 'auto';

    created.addEventListener('loadedmetadata', () => {
      const duration = finite(created.duration);
      if (duration) set({ duration });
      if (pendingSeek > 0) {
        created.currentTime = duration ? Math.min(pendingSeek, Math.max(0, duration - 1)) : pendingSeek;
        pendingSeek = 0;
      }
    });
    created.addEventListener('durationchange', () => {
      const duration = finite(created.duration);
      if (duration) set({ duration });
    });
    created.addEventListener('timeupdate', () => {
      tick(audible(created));
      // Before the first seek lands the element still says 0; keep showing where it is going.
      if (pendingSeek === 0) set({ position: created.currentTime });
    });
    created.addEventListener('playing', () => {
      tick(true);
      set({ status: 'playing', error: null });
      reportPlayback(true, created.currentTime, get().duration, get().rate);
      if (reportTimer === undefined) {
        reportTimer = window.setInterval(() => void save(), PROGRESS_REPORT_SECONDS * 1000);
      }
    });
    created.addEventListener('waiting', () => {
      tick(false);
      if (!created.paused) set({ status: 'loading' });
    });
    created.addEventListener('seeking', () => tick(false));
    created.addEventListener('pause', () => {
      tick(false);
      stopReporting();
      // `pause` also fires right before `ended` and after an error; those have their own state.
      if (created.ended || get().status === 'error') return;
      set(pendingSeek === 0 ? { status: 'paused', position: created.currentTime } : { status: 'paused' });
      reportPlayback(false, get().position, get().duration, get().rate);
      void save();
    });
    created.addEventListener('ended', () => {
      tick(false);
      stopReporting();
      set({ status: 'ended', position: finite(created.duration) || created.currentTime });
      void save().then(() => {
        if (get().sleep.choice === 'end') return clearSleep();
        return get().next();
      });
    });
    created.addEventListener('error', () => {
      tick(false);
      stopReporting();
      if (!get().track || !loaded) return;
      const code = created.error?.code;
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      // 3 is a decode error: the file arrived and this browser cannot play it. Everything else is a
      // file that did not arrive: the network, or a publisher whose URL no longer answers.
      set({ status: 'error', error: offline ? 'offline' : code === 3 ? 'unsupported' : 'unavailable' });
      void save();
    });

    audio = created;
    return created;
  };

  const start = (target: HTMLAudioElement) => {
    set({ status: 'loading', error: null });
    target.play().catch((reason: unknown) => {
      const name = (reason as DOMException | undefined)?.name;
      // Interrupted by a newer load or a pause: not an error, the newer action decides the state.
      if (name === 'AbortError') return;
      // The browser wants a tap first (autoplay policy): stay ready, paused.
      if (name === 'NotAllowedError') return set({ status: 'paused' });
      if (get().status !== 'error') set({ status: 'error', error: 'unavailable' });
    });
  };

  const load = (track: Track, startAt: number, autoplay: boolean) => {
    const target = element();
    pendingSeek = startAt;
    loaded = true;
    set({
      track,
      status: autoplay ? 'loading' : 'paused',
      error: null,
      position: startAt,
      duration: track.durationSeconds,
    });
    target.src = track.audioUrl;
    // A new source resets the speed to the element's default.
    target.defaultPlaybackRate = get().rate;
    target.playbackRate = get().rate;
    describeTrack(track);
    remember();
    if (autoplay) start(target);
  };

  const silence = () => {
    stopReporting();
    window.clearTimeout(saveTimer);
    if (audio && loaded) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    loaded = false;
    pendingSeek = 0;
    describeTrack(null);
  };

  const onHidden = () => {
    // The page may be frozen or discarded without another word: save now.
    if (document.visibilityState === 'hidden') void save();
  };
  const onPageHide = () => void save();
  const onOnline = () => {
    void reporter.flush(playhead());
    const { status, error, track, position } = get();
    if (status === 'error' && error === 'offline' && track) load(track, position, true);
  };

  return {
    ...initial,

    attach(userId, timezone) {
      session = { userId, timezone };
      const saved = readSaved(userId);
      if (saved) {
        set({ rate: saved.rate });
        if (saved.track && !get().track) {
          set({ track: saved.track, position: saved.position, duration: saved.track.durationSeconds });
          describeTrack(saved.track);
        }
      }
      bindMediaActions({
        play: () => get().toggle(),
        pause: () => get().pause(),
        seekBy: (seconds) => get().skip(seconds),
        seekTo: (seconds) => get().seek(seconds),
        next: () => void get().next(),
        stop: () => get().pause(),
      });
      document.addEventListener('visibilitychange', onHidden);
      window.addEventListener('pagehide', onPageHide);
      window.addEventListener('online', onOnline);
    },

    detach() {
      // One last report, then nothing is carried over: the next session may be someone else's.
      void save().finally(() => {
        if (!session) reporter.reset();
      });
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('online', onOnline);
      window.clearTimeout(sleepTimer);
      silence();
      session = null;
      set({ ...initial, rate: get().rate });
    },

    play(episode) {
      const current = get().track;
      if (current?.episodeId === episode.id) {
        if (get().status !== 'playing') get().toggle();
        return;
      }
      // Leaving an episode: what was listened of it is saved before the playhead means something else.
      if (current) void save();
      load(toTrack(episode), startPosition(episode), true);
    },

    toggle() {
      const { track, status, position } = get();
      if (!track) return;
      if (!loaded || status === 'error') return load(track, status === 'ended' ? 0 : position, true);
      const target = element();
      if (!target.paused) return target.pause();
      if (target.ended) target.currentTime = 0;
      start(target);
    },

    pause() {
      if (audio && loaded && !audio.paused) audio.pause();
    },

    seek(seconds) {
      const { track, duration } = get();
      if (!track) return;
      const position = Math.max(0, duration > 0 ? Math.min(seconds, duration) : seconds);
      set({ position });
      // readyState 0 is "knows nothing yet": the jump waits for the metadata.
      if (loaded && audio && audio.readyState > 0) audio.currentTime = position;
      else pendingSeek = position;
      reportPlayback(get().status === 'playing', position, duration, get().rate);
      saveSoon();
    },

    skip(delta) {
      const current = loaded && audio && pendingSeek === 0 ? audio.currentTime : get().position;
      get().seek(current + delta);
    },

    setRate(rate) {
      set({ rate });
      if (audio) {
        audio.defaultPlaybackRate = rate;
        audio.playbackRate = rate;
      }
      reportPlayback(get().status === 'playing', get().position, get().duration, rate);
      remember();
    },

    setSleep(choice) {
      window.clearTimeout(sleepTimer);
      sleepTimer = undefined;
      if (choice === 0 || choice === 'end') return set({ sleep: { choice, endsAt: null } });
      const delay = choice * 60_000;
      set({ sleep: { choice, endsAt: Date.now() + delay } });
      sleepTimer = window.setTimeout(() => {
        get().pause();
        clearSleep();
      }, delay);
    },

    async next() {
      const current = get().track;
      let queue = queryClient.getQueryData<PodcastEpisode[]>(queueQuery.queryKey);
      if (!queue) queue = await queryClient.fetchQuery(queueQuery).catch(() => []);
      const following = nextUp(queue, current?.episodeId ?? null);
      // Someone may have started something else while the queue was being fetched.
      if (following && get().track?.episodeId === current?.episodeId) get().play(following);
    },

    close() {
      void save();
      clearSleep();
      silence();
      set({ ...initial, rate: get().rate });
      remember();
    },

    setSheetOpen(sheetOpen) {
      set({ sheetOpen });
    },
  };
});

/** For the tests: forget the element so the next one starts clean. */
export function resetPlayerForTests(): void {
  audio = null;
  loaded = false;
  pendingSeek = 0;
  session = null;
  reporter.reset();
  window.clearInterval(reportTimer);
  reportTimer = undefined;
  usePlayer.setState(initial);
}
