import type { ListeningProgress, ListeningProgressInput } from '@ascend/contracts';
import {
  MAX_LISTENED_PER_REPORT_SECONDS,
  drainListenClock,
  newListenClock,
  tickListenClock,
  type ListenClock,
} from '@ascend/domain';

/** Where the playhead is, as the audio element says it. */
export interface Playhead {
  episodeId: string;
  positionSeconds: number;
  durationSeconds: number;
}

export interface ReporterDeps {
  send(episodeId: string, body: ListeningProgressInput, idempotencyKey: string): Promise<ListeningProgress>;
  /** Today in the user's time zone. */
  day(): string;
  newKey(): string;
  /** A failure that trying again may cure: offline, a timeout, a 5xx. */
  isTransient(error: unknown): boolean;
  onSaved(result: ListeningProgress, playhead: Playhead): void;
}

interface Report {
  playhead: Playhead;
  body: ListeningProgressInput;
  key: string;
}

/**
 * Turns playback into progress reports.
 *
 * - Listening time comes from the wall clock, ticked while audio is really playing (`@ascend/domain`),
 *   never from the playhead: dragging the scrubber forward adds nothing.
 * - Each report carries its own idempotency key. A report that could not be delivered is kept and sent
 *   again, with the same key and the same body, before anything newer: if the first attempt did reach
 *   the server, the retry is answered from the stored response and the seconds are not counted twice.
 * - Reports go out one at a time, in order.
 */
export class ProgressReporter {
  private clock: ListenClock = newListenClock();
  private undelivered: Report | null = null;
  private chain: Promise<void> = Promise.resolve();
  private saved: { episodeId: string; positionSeconds: number } | null = null;

  constructor(private readonly deps: ReporterDeps) {}

  /** Feed it the clock whenever playback moves or stops. */
  tick(nowMs: number, playing: boolean): void {
    this.clock = tickListenClock(this.clock, nowMs, playing);
  }

  /** Whole seconds listened and not sent yet. */
  get pendingSeconds(): number {
    return Math.floor(this.clock.pendingMs / 1000);
  }

  /** Sends what there is to send. Safe to call as often as wanted: without news it does nothing. */
  flush(playhead: Playhead | null): Promise<void> {
    this.chain = this.chain.then(() => this.run(playhead)).catch(() => undefined);
    return this.chain;
  }

  /**
   * Forgets everything that was not delivered. Called when the session ends: time one account listened
   * must never be sent later under the cookie of another.
   */
  reset(): void {
    this.clock = newListenClock();
    this.undelivered = null;
    this.saved = null;
  }

  private async run(playhead: Playhead | null): Promise<void> {
    if (this.undelivered) {
      if (!(await this.deliver(this.undelivered))) return;
      this.undelivered = null;
    }
    if (!playhead) return;

    const drained = drainListenClock(this.clock);
    const listenedSeconds = Math.min(drained.seconds, MAX_LISTENED_PER_REPORT_SECONDS);
    // What does not fit in one report stays in the clock for the next.
    this.clock = {
      ...drained.clock,
      pendingMs: drained.clock.pendingMs + (drained.seconds - listenedSeconds) * 1000,
    };

    const positionSeconds = wholeSeconds(playhead.positionSeconds);
    const moved =
      this.saved?.episodeId !== playhead.episodeId || this.saved.positionSeconds !== positionSeconds;
    if (listenedSeconds === 0 && !moved) return;

    const report: Report = {
      playhead,
      body: {
        positionSeconds,
        durationSeconds: wholeSeconds(playhead.durationSeconds),
        listenedSeconds,
        day: this.deps.day(),
      },
      key: this.deps.newKey(),
    };
    if (!(await this.deliver(report))) this.undelivered = report;
  }

  /** True when the report needs no further attempt: it was saved, or refused for good. */
  private async deliver(report: Report): Promise<boolean> {
    try {
      const result = await this.deps.send(report.playhead.episodeId, report.body, report.key);
      this.saved = { episodeId: report.playhead.episodeId, positionSeconds: report.body.positionSeconds };
      this.deps.onSaved(result, report.playhead);
      return true;
    } catch (error) {
      // An episode that left the catalog or a day that is out of range will never be accepted.
      return !this.deps.isTransient(error);
    }
  }
}

function wholeSeconds(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}
