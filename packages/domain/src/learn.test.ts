import { describe, expect, it } from 'vitest';
import {
  MAX_LISTENED_PER_DAY_SECONDS,
  MAX_LISTENED_PER_REPORT_SECONDS,
  addListened,
  creditedSeconds,
  drainListenClock,
  isEpisodeFinished,
  learnGoalFraction,
  listenedMinutes,
  newListenClock,
  resumePosition,
  tickListenClock,
} from './learn.js';

describe('listening time', () => {
  it('counts whole minutes', () => {
    expect(listenedMinutes(0)).toBe(0);
    expect(listenedMinutes(59)).toBe(0);
    expect(listenedMinutes(60)).toBe(1);
    expect(listenedMinutes(899)).toBe(14);
    expect(listenedMinutes(900)).toBe(15);
    expect(listenedMinutes(-5)).toBe(0);
  });

  it('credits a report only up to what a report can carry', () => {
    expect(creditedSeconds(15)).toBe(15);
    expect(creditedSeconds(15.9)).toBe(15);
    expect(creditedSeconds(0)).toBe(0);
    expect(creditedSeconds(-3)).toBe(0);
    expect(creditedSeconds(Number.NaN)).toBe(0);
    expect(creditedSeconds(100_000)).toBe(MAX_LISTENED_PER_REPORT_SECONDS);
  });

  it('never lets a day hold more than a day', () => {
    expect(addListened(100, 15)).toBe(115);
    expect(addListened(MAX_LISTENED_PER_DAY_SECONDS - 5, 600)).toBe(MAX_LISTENED_PER_DAY_SECONDS);
  });

  it('measures the goal as a fraction', () => {
    expect(learnGoalFraction(0)).toBe(0);
    expect(learnGoalFraction(450)).toBe(0.5);
    expect(learnGoalFraction(5000)).toBe(1);
    expect(learnGoalFraction(600, 20)).toBe(0.5);
    expect(learnGoalFraction(0, 0)).toBe(1);
  });
});

describe('finishing and resuming an episode', () => {
  it('finishes inside the last 30 seconds or the last 3%, whichever comes first', () => {
    // Five minutes: the last 30 seconds are more than 3%.
    expect(isEpisodeFinished(270, 300)).toBe(true);
    expect(isEpisodeFinished(269, 300)).toBe(false);
    // Three hours: 3% is more than five minutes of credits.
    expect(isEpisodeFinished(10_476, 10_800)).toBe(true);
    expect(isEpisodeFinished(10_475, 10_800)).toBe(false);
    expect(isEpisodeFinished(1800, 1800)).toBe(true);
    expect(isEpisodeFinished(900, 1800)).toBe(false);
  });

  it('never finishes an episode whose duration is unknown', () => {
    expect(isEpisodeFinished(500, 0)).toBe(false);
  });

  it('resumes where it stopped, unless there is nothing to resume', () => {
    expect(resumePosition(600, 1800, false)).toBe(600);
    expect(resumePosition(5, 1800, false)).toBe(0);
    expect(resumePosition(1790, 1800, false)).toBe(0);
    expect(resumePosition(1700, 1800, false)).toBe(1700);
    expect(resumePosition(600, 1800, true)).toBe(0);
    expect(resumePosition(600, 0, false)).toBe(600);
  });
});

describe('listen clock', () => {
  it('adds the time between two ticks of playback', () => {
    let clock = newListenClock();
    clock = tickListenClock(clock, 1_000, true);
    clock = tickListenClock(clock, 1_250, true);
    clock = tickListenClock(clock, 1_500, true);
    expect(clock.pendingMs).toBe(500);
  });

  it('ignores a pause: the first tick after it only restarts the clock', () => {
    let clock = newListenClock();
    clock = tickListenClock(clock, 0, true);
    clock = tickListenClock(clock, 1_000, true);
    clock = tickListenClock(clock, 1_200, false);
    clock = tickListenClock(clock, 60_000, true);
    clock = tickListenClock(clock, 60_250, true);
    expect(clock.pendingMs).toBe(1_250);
  });

  it('ignores gaps that playback cannot explain (a stall, a suspended tab, a clock that jumped)', () => {
    let clock = newListenClock();
    clock = tickListenClock(clock, 0, true);
    clock = tickListenClock(clock, 30_000, true);
    clock = tickListenClock(clock, 29_000, true);
    clock = tickListenClock(clock, 29_300, true);
    expect(clock.pendingMs).toBe(300);
  });

  it('is indifferent to seeking: only the clock matters, not the position', () => {
    // A seek moves the position by minutes while the wall clock moves by a quarter of a second.
    let clock = newListenClock();
    clock = tickListenClock(clock, 10_000, true);
    clock = tickListenClock(clock, 10_250, true);
    expect(clock.pendingMs).toBe(250);
  });

  it('drains whole seconds and keeps the remainder', () => {
    const drained = drainListenClock({ lastTickMs: 5_000, pendingMs: 15_400 });
    expect(drained.seconds).toBe(15);
    expect(drained.clock).toEqual({ lastTickMs: 5_000, pendingMs: 400 });
    expect(drainListenClock(newListenClock()).seconds).toBe(0);
  });
});
