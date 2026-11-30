import { describe, expect, it } from 'vitest';
import type { Day } from './day.js';
import { addDays, eachDay } from './day.js';
import type { HabitKind, LogStatus, StreakHabit } from './habits.js';
import {
  ALL_WEEKDAYS,
  computeStreak,
  countsTowardDay,
  hasScheduledHabits,
  isScheduledOn,
  normalizeTarget,
  normalizeWeekdays,
  perfectDayStreak,
  RECENT_DAYS,
  recentDays,
  resolveLog,
  summarizeDay,
  weekCount,
  weeklyAwardDay,
} from './habits.js';
import { DEFAULT_HABIT_XP, XP } from './xp.js';

// 2026-11-30 is a Monday.
const MONDAY = '2026-11-30';
const WEEKDAYS_ONLY = [1, 2, 3, 4, 5];

function habit(kind: HabitKind, overrides: Partial<StreakHabit> = {}): StreakHabit {
  return { kind, target: 1, weekdays: ALL_WEEKDAYS, startedOn: '2026-09-01', ...overrides };
}

function logs(entries: Record<Day, LogStatus>): Map<Day, LogStatus> {
  return new Map(Object.entries(entries));
}

function doneOn(days: Day[]): Map<Day, LogStatus> {
  return new Map(days.map((day) => [day, 'done' as const]));
}

describe('defaults', () => {
  it('match the XP table of the product', () => {
    expect(DEFAULT_HABIT_XP).toEqual({ build: 10, quit: 20, count: 10, timed: 15, weekly: 15 });
    expect(XP).toEqual({ task: 15, morning: 20, wheel: 30, goalAchieved: 200, perfectDay: 25 });
  });
});

describe('normalizeTarget', () => {
  it('forces 1 for build and quit', () => {
    expect(normalizeTarget('build', 9)).toBe(1);
    expect(normalizeTarget('quit', undefined)).toBe(1);
  });

  it('defaults and bounds the measured kinds', () => {
    expect(normalizeTarget('count', undefined)).toBe(1);
    expect(normalizeTarget('timed', undefined)).toBe(10);
    expect(normalizeTarget('weekly', undefined)).toBe(3);
    expect(normalizeTarget('count', 8)).toBe(8);
    expect(normalizeTarget('weekly', 8)).toBeNull();
    expect(normalizeTarget('timed', 1441)).toBeNull();
    expect(normalizeTarget('count', 0)).toBeNull();
    expect(normalizeTarget('count', 2.5)).toBeNull();
  });
});

describe('normalizeWeekdays', () => {
  it('defaults to every day, sorts and removes repeats', () => {
    expect(normalizeWeekdays(undefined)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(normalizeWeekdays([5, 1, 1, 3])).toEqual([1, 3, 5]);
  });

  it('rejects an empty list and values outside the week', () => {
    expect(normalizeWeekdays([])).toBeNull();
    expect(normalizeWeekdays([7])).toBeNull();
    expect(normalizeWeekdays([-1, 2])).toBeNull();
    expect(normalizeWeekdays([1.5])).toBeNull();
  });
});

describe('isScheduledOn', () => {
  it('follows the weekdays from the start day on', () => {
    const schedule = { weekdays: WEEKDAYS_ONLY, startedOn: '2026-11-25' };
    expect(isScheduledOn(schedule, MONDAY)).toBe(true);
    expect(isScheduledOn(schedule, '2026-11-29')).toBe(false);
    expect(isScheduledOn(schedule, '2026-11-24')).toBe(false);
    expect(isScheduledOn(schedule, '2026-11-25')).toBe(true);
  });
});

describe('resolveLog', () => {
  it('build: done or clear', () => {
    const build = { kind: 'build' as const, target: 1 };
    expect(resolveLog(build, { status: 'done' })).toEqual({ ok: true, log: { status: 'done', value: 1 } });
    expect(resolveLog(build, { status: 'clear' })).toEqual({ ok: true, log: null });
    expect(resolveLog(build, { status: 'slipped' })).toMatchObject({ ok: false, field: 'status' });
    expect(resolveLog(build, { value: 1 })).toMatchObject({ ok: false, field: 'value' });
    expect(resolveLog(build, {})).toMatchObject({ ok: false, reason: 'empty' });
  });

  it('quit: held, slipped or clear', () => {
    const quit = { kind: 'quit' as const, target: 1 };
    expect(resolveLog(quit, { status: 'done' })).toEqual({ ok: true, log: { status: 'done', value: 1 } });
    expect(resolveLog(quit, { status: 'slipped' })).toEqual({
      ok: true,
      log: { status: 'slipped', value: 0 },
    });
    expect(resolveLog(quit, { status: 'clear' })).toEqual({ ok: true, log: null });
  });

  it('count: the value decides between pending, partial and done', () => {
    const count = { kind: 'count' as const, target: 8 };
    expect(resolveLog(count, { value: 3 })).toEqual({ ok: true, log: { status: 'partial', value: 3 } });
    expect(resolveLog(count, { value: 8 })).toEqual({ ok: true, log: { status: 'done', value: 8 } });
    expect(resolveLog(count, { value: 11 })).toEqual({ ok: true, log: { status: 'done', value: 11 } });
    expect(resolveLog(count, { value: 0 })).toEqual({ ok: true, log: null });
    expect(resolveLog(count, { status: 'done' })).toEqual({ ok: true, log: { status: 'done', value: 8 } });
    expect(resolveLog(count, { status: 'done', value: 2 })).toEqual({
      ok: true,
      log: { status: 'partial', value: 2 },
    });
    expect(resolveLog(count, { status: 'clear' })).toEqual({ ok: true, log: null });
    expect(resolveLog(count, { status: 'slipped' })).toMatchObject({ ok: false, field: 'status' });
    expect(resolveLog(count, { value: -1 })).toMatchObject({ ok: false, field: 'value' });
    expect(resolveLog(count, { value: 1.5 })).toMatchObject({ ok: false, field: 'value' });
  });

  it('timed: minutes against the target', () => {
    const timed = { kind: 'timed' as const, target: 30 };
    expect(resolveLog(timed, { value: 10 })).toEqual({ ok: true, log: { status: 'partial', value: 10 } });
    expect(resolveLog(timed, { value: 45 })).toEqual({ ok: true, log: { status: 'done', value: 45 } });
  });

  it('weekly: a check on the day', () => {
    const weekly = { kind: 'weekly' as const, target: 3 };
    expect(resolveLog(weekly, { status: 'done' })).toEqual({ ok: true, log: { status: 'done', value: 1 } });
    expect(resolveLog(weekly, { status: 'clear' })).toEqual({ ok: true, log: null });
    expect(resolveLog(weekly, { status: 'slipped' })).toMatchObject({ ok: false });
  });
});

describe('computeStreak: build, count and timed', () => {
  it('counts consecutive scheduled days done, ending today when today is done', () => {
    const done = doneOn(['2026-11-27', '2026-11-28', '2026-11-29', MONDAY]);
    expect(computeStreak(habit('build'), done, MONDAY)).toEqual({ current: 4, best: 4, unit: 'days' });
  });

  it('does not break while today is still open', () => {
    const done = doneOn(['2026-11-27', '2026-11-28', '2026-11-29']);
    expect(computeStreak(habit('build'), done, MONDAY).current).toBe(3);
  });

  it('breaks on a scheduled day that was missed', () => {
    const done = doneOn(['2026-11-25', '2026-11-26', '2026-11-28', '2026-11-29']);
    expect(computeStreak(habit('build'), done, MONDAY)).toEqual({ current: 2, best: 2, unit: 'days' });
  });

  it('keeps the best run after a break', () => {
    const done = doneOn([...eachDay('2026-11-01', '2026-11-10'), '2026-11-29', MONDAY]);
    expect(computeStreak(habit('build'), done, MONDAY)).toEqual({ current: 2, best: 10, unit: 'days' });
  });

  it('skips days off: they neither break nor extend', () => {
    const weekdays = habit('build', { weekdays: WEEKDAYS_ONLY });
    // Thursday and Friday done, weekend off (one of them logged anyway), Monday done.
    const done = doneOn(['2026-11-26', '2026-11-27', '2026-11-28', MONDAY]);
    expect(computeStreak(weekdays, done, MONDAY).current).toBe(3);
    // On Sunday, a day off, the run still stands.
    expect(computeStreak(weekdays, doneOn(['2026-11-26', '2026-11-27']), '2026-11-29').current).toBe(2);
  });

  it('treats partial as not done', () => {
    const count = habit('count', { target: 8 });
    const partial = logs({ '2026-11-27': 'done', '2026-11-28': 'partial', '2026-11-29': 'done' });
    expect(computeStreak(count, partial, MONDAY).current).toBe(1);
    expect(computeStreak(habit('timed', { target: 30 }), partial, MONDAY).best).toBe(1);
  });

  it('ignores logs before the start and habits that start in the future', () => {
    const late = habit('build', { startedOn: '2026-11-29' });
    expect(computeStreak(late, doneOn(['2026-11-27', '2026-11-28', '2026-11-29']), MONDAY).current).toBe(1);
    expect(computeStreak(habit('build', { startedOn: '2026-12-05' }), new Map(), MONDAY)).toEqual({
      current: 0,
      best: 0,
      unit: 'days',
    });
  });
});

describe('computeStreak: quit', () => {
  const quit = habit('quit', { startedOn: '2026-11-20' });

  it('counts the days since the last slip, even the ones nobody logged', () => {
    const slipped = logs({ '2026-11-24': 'slipped' });
    // 25th to 29th are five clean days; today (30th) is open.
    expect(computeStreak(quit, slipped, MONDAY)).toEqual({ current: 5, best: 5, unit: 'days' });
  });

  it('adds today once it is held', () => {
    const held = logs({ '2026-11-24': 'slipped', [MONDAY]: 'done' });
    expect(computeStreak(quit, held, MONDAY).current).toBe(6);
  });

  it('goes to zero on the day of a slip and keeps the best run', () => {
    const slippedToday = logs({ [MONDAY]: 'slipped' });
    expect(computeStreak(quit, slippedToday, MONDAY)).toEqual({ current: 0, best: 10, unit: 'days' });
  });

  it('counts from the start when there was never a slip', () => {
    expect(computeStreak(quit, new Map(), MONDAY).current).toBe(10);
  });

  it('resets on a slip logged on a day off', () => {
    const weekdays = habit('quit', { startedOn: '2026-11-16', weekdays: WEEKDAYS_ONLY });
    const slipped = logs({ '2026-11-28': 'slipped' });
    // Clean scheduled days from the 16th to the 27th are ten; the Saturday slip clears them.
    expect(computeStreak(weekdays, slipped, MONDAY)).toEqual({ current: 0, best: 10, unit: 'days' });
  });
});

describe('computeStreak: weekly', () => {
  const weekly = habit('weekly', { target: 3, startedOn: '2026-11-02' });
  const week = (monday: Day, checks: number) => eachDay(monday, addDays(monday, checks - 1));

  it('counts consecutive ISO weeks that reached the target', () => {
    const done = doneOn([...week('2026-11-09', 3), ...week('2026-11-16', 4), ...week('2026-11-23', 3)]);
    // The current week has no checks yet and does not break the run.
    expect(computeStreak(weekly, done, MONDAY)).toEqual({ current: 3, best: 3, unit: 'weeks' });
  });

  it('adds the current week as soon as it reaches the target', () => {
    const done = doneOn([...week('2026-11-23', 3), ...week(MONDAY, 3)]);
    expect(computeStreak(weekly, done, '2026-12-02').current).toBe(2);
  });

  it('breaks on a past week below the target', () => {
    const done = doneOn([
      ...week('2026-11-02', 3),
      ...week('2026-11-09', 3),
      ...week('2026-11-16', 2),
      ...week('2026-11-23', 3),
    ]);
    expect(computeStreak(weekly, done, MONDAY)).toEqual({ current: 1, best: 2, unit: 'weeks' });
  });

  it('counts checks and finds the day that earned the week', () => {
    const done = doneOn(['2026-11-30', '2026-12-02', '2026-12-05', '2026-11-28']);
    expect(weekCount(done, '2026-12-03')).toBe(3);
    expect(weekCount(done, '2026-11-29')).toBe(1);
    expect(weeklyAwardDay(done, '2026-12-01', 3)).toBe('2026-12-05');
    expect(weeklyAwardDay(done, '2026-12-01', 2)).toBe('2026-12-02');
    expect(weeklyAwardDay(done, '2026-12-01', 4)).toBeNull();
    expect(weeklyAwardDay(done, '2026-11-29', 1)).toBe('2026-11-28');
  });
});

describe('the day as a whole', () => {
  const started = '2026-11-01';
  const build = { kind: 'build' as const, weekdays: ALL_WEEKDAYS, startedOn: started };
  const weekdaysOnly = { kind: 'count' as const, weekdays: WEEKDAYS_ONLY, startedOn: started };
  const weekly = { kind: 'weekly' as const, weekdays: ALL_WEEKDAYS, startedOn: started };

  it('leaves weekly habits out of the day ring', () => {
    expect(countsTowardDay('weekly')).toBe(false);
    expect(countsTowardDay('quit')).toBe(true);
  });

  it('is perfect when every scheduled habit is done', () => {
    const summary = summarizeDay(
      [
        { habit: build, status: 'done' },
        { habit: weekdaysOnly, status: 'done' },
        { habit: weekly, status: 'pending' },
      ],
      MONDAY,
    );
    expect(summary).toEqual({ scheduled: 2, done: 2, perfectDay: true });
  });

  it('is not perfect with a partial, a slip or nothing scheduled', () => {
    expect(summarizeDay([{ habit: build, status: 'partial' }], MONDAY).perfectDay).toBe(false);
    expect(summarizeDay([{ habit: build, status: 'slipped' }], MONDAY).perfectDay).toBe(false);
    expect(summarizeDay([{ habit: weekdaysOnly, status: 'done' }], '2026-11-29')).toEqual({
      scheduled: 0,
      done: 0,
      perfectDay: false,
    });
    expect(summarizeDay([], MONDAY).perfectDay).toBe(false);
  });

  it('ignores habits that had not started yet', () => {
    const future = { kind: 'build' as const, weekdays: ALL_WEEKDAYS, startedOn: '2026-12-01' };
    expect(
      summarizeDay(
        [
          { habit: build, status: 'done' },
          { habit: future, status: 'pending' },
        ],
        MONDAY,
      ).perfectDay,
    ).toBe(true);
  });

  it('counts consecutive perfect days, forgiving today and days with nothing scheduled', () => {
    const habits = [weekdaysOnly];
    const expected = (day: Day) => hasScheduledHabits(habits, day);
    const perfect = new Set(['2026-11-25', '2026-11-26', '2026-11-27']);
    // Weekend had nothing scheduled, Monday is open: the run of three stands.
    expect(perfectDayStreak(perfect, MONDAY, expected)).toBe(3);
    expect(perfectDayStreak(new Set([...perfect, MONDAY]), MONDAY, expected)).toBe(4);
    // On Tuesday, a missed Monday breaks it.
    expect(perfectDayStreak(perfect, '2026-12-01', expected)).toBe(0);
    expect(perfectDayStreak(new Set(), MONDAY, () => true)).toBe(0);
  });
});

describe('recentDays', () => {
  it('returns fourteen days ending today, oldest first', () => {
    const days = recentDays(habit('build'), new Map(), MONDAY);
    expect(days).toHaveLength(RECENT_DAYS);
    expect(days.map((entry) => entry.day)).toEqual(eachDay('2026-11-17', MONDAY));
    expect(days.every((entry) => entry.scheduled && entry.status === 'pending')).toBe(true);
  });

  it('reports what the log says for build, count and timed, and pending without one', () => {
    const count = habit('count', { target: 8 });
    const days = recentDays(count, logs({ '2026-11-28': 'partial', '2026-11-29': 'done' }), MONDAY);
    expect(days.slice(-3)).toEqual([
      { day: '2026-11-28', status: 'partial', scheduled: true },
      { day: '2026-11-29', status: 'done', scheduled: true },
      { day: MONDAY, status: 'pending', scheduled: true },
    ]);
  });

  it('marks days off and days before the start as not scheduled', () => {
    const weekdays = habit('build', { weekdays: WEEKDAYS_ONLY, startedOn: '2026-11-25' });
    const byDay = new Map(recentDays(weekdays, new Map(), MONDAY).map((entry) => [entry.day, entry]));
    expect(byDay.get('2026-11-24')).toMatchObject({ scheduled: false, status: 'pending' });
    expect(byDay.get('2026-11-25')).toMatchObject({ scheduled: true });
    expect(byDay.get('2026-11-28')).toMatchObject({ scheduled: false, status: 'pending' }); // Saturday
    expect(byDay.get(MONDAY)).toMatchObject({ scheduled: true });
  });

  it('quit: a scheduled day that ended without an answer was held; today stays open', () => {
    const quit = habit('quit', { startedOn: '2026-11-20', weekdays: WEEKDAYS_ONLY });
    const days = recentDays(quit, logs({ '2026-11-24': 'slipped', '2026-11-28': 'slipped' }), MONDAY);
    const status = Object.fromEntries(days.map((entry) => [entry.day, entry.status]));
    expect(status['2026-11-19']).toBe('pending'); // before the start
    expect(status['2026-11-20']).toBe('done');
    expect(status['2026-11-22']).toBe('pending'); // Sunday, a day off
    expect(status['2026-11-24']).toBe('slipped');
    expect(status['2026-11-27']).toBe('done');
    expect(status['2026-11-28']).toBe('slipped'); // a slip on a day off still shows
    expect(status[MONDAY]).toBe('pending');
  });

  it('quit: the held days of the strip are the days the streak counts', () => {
    const quit = habit('quit', { startedOn: '2026-11-20' });
    const history = logs({ '2026-11-24': 'slipped' });
    const days = recentDays(quit, history, MONDAY);
    const sinceSlip = days.filter((entry) => entry.day > '2026-11-24' && entry.status === 'done').length;
    expect(sinceSlip).toBe(computeStreak(quit, history, MONDAY).current);
  });

  it('weekly: each check is a done day', () => {
    const weekly = habit('weekly', { target: 3 });
    const days = recentDays(weekly, doneOn(['2026-11-24', '2026-11-26']), MONDAY);
    expect(days.filter((entry) => entry.status === 'done').map((entry) => entry.day)).toEqual([
      '2026-11-24',
      '2026-11-26',
    ]);
    expect(days.filter((entry) => entry.status === 'pending')).toHaveLength(12);
  });

  it('takes another length', () => {
    expect(recentDays(habit('build'), new Map(), MONDAY, 7).map((entry) => entry.day)).toEqual(
      eachDay(addDays(MONDAY, -6), MONDAY),
    );
  });
});
