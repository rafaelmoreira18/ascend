/**
 * Rules of listening: what counts as time spent learning, when an episode is finished, and the daily
 * goal the `learn` system habit starts with. The API applies them when progress is saved; the web uses
 * the same ones to show the day's progress while the audio plays.
 */

/** Minutes of listening that make the `learn` habit done on a new account. The habit's target can change. */
export const LEARN_GOAL_MINUTES = 15;
export const LEARN_GOAL_SECONDS = LEARN_GOAL_MINUTES * 60;

/** How often the player reports progress while it plays. */
export const PROGRESS_REPORT_SECONDS = 15;

/**
 * The most listening one report may claim. Reports come every few seconds; the slack covers a phone
 * that was offline for a while and sends what it accumulated in one go.
 */
export const MAX_LISTENED_PER_REPORT_SECONDS = 600;

/** A day has this many seconds: no account can have listened to more. */
export const MAX_LISTENED_PER_DAY_SECONDS = 86_400;

/** An episode this close to its end is finished: outros and credits are not worth a "continue". */
export const FINISH_TAIL_SECONDS = 30;
export const FINISH_FRACTION = 0.97;

/** Below this position there is nothing to resume: the episode has barely started. */
export const RESUME_MIN_SECONDS = 10;

/** Whole minutes listened: the value of the `learn` habit's log. */
export function listenedMinutes(seconds: number): number {
  return Math.max(0, Math.floor(seconds / 60));
}

/** What a report adds to the day, never negative and never more than a report can honestly carry. */
export function creditedSeconds(reported: number): number {
  if (!Number.isFinite(reported) || reported <= 0) return 0;
  return Math.min(Math.floor(reported), MAX_LISTENED_PER_REPORT_SECONDS);
}

/** The day's total after a report, held under the length of a day. */
export function addListened(daySeconds: number, reported: number): number {
  return Math.min(MAX_LISTENED_PER_DAY_SECONDS, Math.max(0, daySeconds) + creditedSeconds(reported));
}

/** True when the position is at the end, or close enough to it. An unknown duration never finishes. */
export function isEpisodeFinished(positionSeconds: number, durationSeconds: number): boolean {
  if (!(durationSeconds > 0)) return false;
  const tail = durationSeconds - positionSeconds;
  return tail <= FINISH_TAIL_SECONDS || positionSeconds / durationSeconds >= FINISH_FRACTION;
}

/** Where playback should start again: the saved position, or the beginning when there is nothing to resume. */
export function resumePosition(positionSeconds: number, durationSeconds: number, completed: boolean): number {
  if (completed || positionSeconds < RESUME_MIN_SECONDS) return 0;
  if (isEpisodeFinished(positionSeconds, durationSeconds)) return 0;
  return positionSeconds;
}

/** Share of the day's goal already listened, from 0 to 1. */
export function learnGoalFraction(daySeconds: number, goalMinutes: number = LEARN_GOAL_MINUTES): number {
  if (goalMinutes <= 0) return 1;
  return Math.min(1, Math.max(0, daySeconds) / (goalMinutes * 60));
}

/**
 * Listening time is measured by the wall clock while the audio is actually playing. `tick` is fed the
 * clock whenever the player reports that time moved: the gap since the previous tick counts only when
 * both happened during playback and the gap is plausible, so a seek, a stall, a pause or a device that
 * slept adds nothing. Players tick about four times a second; the limit leaves room for a throttled tab.
 */
export const MAX_TICK_GAP_MS = 5_000;

export interface ListenClock {
  /** Clock reading of the previous tick while playing, or null when not playing. */
  lastTickMs: number | null;
  /** Milliseconds counted and not reported yet. */
  pendingMs: number;
}

export function newListenClock(): ListenClock {
  return { lastTickMs: null, pendingMs: 0 };
}

export function tickListenClock(clock: ListenClock, nowMs: number, playing: boolean): ListenClock {
  if (!playing) return { lastTickMs: null, pendingMs: clock.pendingMs };
  if (clock.lastTickMs === null) return { lastTickMs: nowMs, pendingMs: clock.pendingMs };
  const gap = nowMs - clock.lastTickMs;
  const counted = gap > 0 && gap <= MAX_TICK_GAP_MS ? gap : 0;
  return { lastTickMs: nowMs, pendingMs: clock.pendingMs + counted };
}

/** Takes the whole seconds out of the clock for a report and leaves the remainder to keep counting. */
export function drainListenClock(clock: ListenClock): { clock: ListenClock; seconds: number } {
  const seconds = Math.floor(clock.pendingMs / 1000);
  return { clock: { lastTickMs: clock.lastTickMs, pendingMs: clock.pendingMs - seconds * 1000 }, seconds };
}
