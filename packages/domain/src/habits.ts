import type { Day } from './day.js';
import { dayFromNumber, dayNumber, isoWeekStartNumber, weekdayOfNumber } from './day.js';

export const HABIT_KINDS = ['build', 'quit', 'count', 'timed', 'weekly'] as const;
export type HabitKind = (typeof HABIT_KINDS)[number];

/** What a stored log says. A day without a log is `pending`. */
export const LOG_STATUSES = ['done', 'slipped', 'partial'] as const;
export type LogStatus = (typeof LOG_STATUSES)[number];
export type DayStatus = 'pending' | LogStatus;

export const ALL_WEEKDAYS: readonly number[] = [0, 1, 2, 3, 4, 5, 6];

/** Target used when the user gives none: build and quit are a single check by definition. */
export const DEFAULT_HABIT_TARGET: Record<HabitKind, number> = {
  build: 1,
  quit: 1,
  count: 1,
  timed: 10,
  weekly: 3,
};

/** Upper bound per kind: a count, the minutes of a day, the days of a week. */
export const MAX_HABIT_TARGET: Record<HabitKind, number> = {
  build: 1,
  quit: 1,
  count: 100_000,
  timed: 1440,
  weekly: 7,
};

export const MAX_HABIT_XP = 100;

/** Kinds whose daily input is a number measured against the target. */
export function isMeasured(kind: HabitKind): boolean {
  return kind === 'count' || kind === 'timed';
}

/**
 * Weekly habits are judged by the ISO week, so they stay out of the day ring and never block a perfect
 * day: missing the gym on Monday does not make Monday imperfect when the promise is three times a week.
 */
export function countsTowardDay(kind: HabitKind): boolean {
  return kind !== 'weekly';
}

export function streakUnit(kind: HabitKind): 'days' | 'weeks' {
  return kind === 'weekly' ? 'weeks' : 'days';
}

/** The target a habit of `kind` ends up with, or `null` when the requested one is not acceptable. */
export function normalizeTarget(kind: HabitKind, target: number | undefined | null): number | null {
  if (kind === 'build' || kind === 'quit') return 1;
  if (target === undefined || target === null) return DEFAULT_HABIT_TARGET[kind];
  if (!Number.isInteger(target) || target < 1 || target > MAX_HABIT_TARGET[kind]) return null;
  return target;
}

/** Sorted, de-duplicated weekdays, or `null` when the list is empty or has a value outside 0..6. */
export function normalizeWeekdays(weekdays: readonly number[] | undefined | null): number[] | null {
  if (weekdays === undefined || weekdays === null) return [...ALL_WEEKDAYS];
  if (weekdays.length === 0) return null;
  if (weekdays.some((weekday) => !Number.isInteger(weekday) || weekday < 0 || weekday > 6)) return null;
  return [...new Set(weekdays)].sort((a, b) => a - b);
}

export interface HabitSchedule {
  weekdays: readonly number[];
  startedOn: Day;
}

/** A habit is expected on its weekdays, from the day it started. */
export function isScheduledOn(habit: HabitSchedule, day: Day): boolean {
  if (day < habit.startedOn) return false;
  return habit.weekdays.includes(weekdayOfNumber(dayNumber(day)));
}

// ---------------------------------------------------------------------------------------------------
// Logging a day

export interface LogInput {
  status?: 'done' | 'slipped' | 'clear';
  value?: number;
}

/** The row a day should have after an input; `null` means no row (the day goes back to pending). */
export type LogState = { status: LogStatus; value: number } | null;

export type LogRejection = 'empty' | 'status_not_allowed' | 'value_not_allowed' | 'value_invalid';

export type LogResolution =
  { ok: true; log: LogState } | { ok: false; field: 'status' | 'value'; reason: LogRejection };

export const MAX_LOG_VALUE = 1_000_000;

/**
 * Turns what the user sent into the stored log, per kind:
 * - build and weekly: `done` or `clear`;
 * - quit: `done` (held), `slipped` or `clear`;
 * - count and timed: the value decides (`0` clears, below the target is `partial`, at or above it is
 *   `done`); `done` without a value is a shortcut for "I reached the target".
 */
export function resolveLog(habit: { kind: HabitKind; target: number }, input: LogInput): LogResolution {
  const { status, value } = input;
  if (status === undefined && value === undefined) return { ok: false, field: 'status', reason: 'empty' };

  if (isMeasured(habit.kind)) {
    if (status === 'slipped') return { ok: false, field: 'status', reason: 'status_not_allowed' };
    if (status === 'clear') return { ok: true, log: null };
    const amount = value ?? habit.target;
    if (!Number.isInteger(amount) || amount < 0 || amount > MAX_LOG_VALUE) {
      return { ok: false, field: 'value', reason: 'value_invalid' };
    }
    if (amount === 0) return { ok: true, log: null };
    return { ok: true, log: { status: amount >= habit.target ? 'done' : 'partial', value: amount } };
  }

  if (value !== undefined) return { ok: false, field: 'value', reason: 'value_not_allowed' };
  if (status === 'clear') return { ok: true, log: null };
  if (status === 'done') return { ok: true, log: { status: 'done', value: 1 } };
  if (habit.kind === 'quit') return { ok: true, log: { status: 'slipped', value: 0 } };
  return { ok: false, field: 'status', reason: 'status_not_allowed' };
}

// ---------------------------------------------------------------------------------------------------
// Streaks

export interface Streak {
  current: number;
  best: number;
  unit: 'days' | 'weeks';
}

export interface StreakHabit extends HabitSchedule {
  kind: HabitKind;
  target: number;
}

/** Status of each logged day of one habit. */
export type HabitLogs = ReadonlyMap<Day, LogStatus>;

function indexByNumber(logs: HabitLogs): Map<number, LogStatus> {
  const byNumber = new Map<number, LogStatus>();
  for (const [day, status] of logs) byNumber.set(dayNumber(day), status);
  return byNumber;
}

/**
 * Current and best streak as of `today`.
 *
 * Shared rules: only scheduled days count, a day off neither breaks nor extends the run, and today does
 * not break it while it is still open (it only adds to the run once it is done).
 * - build, count, timed: consecutive scheduled days done.
 * - quit: scheduled days since the last slip; a slip on any day resets the run, and a day without an
 *   answer still counts as held once it is over.
 * - weekly: consecutive ISO weeks with at least `target` checks.
 */
export function computeStreak(habit: StreakHabit, logs: HabitLogs, today: Day): Streak {
  const unit = streakUnit(habit.kind);
  const first = dayNumber(habit.startedOn);
  const last = dayNumber(today);
  if (first > last) return { current: 0, best: 0, unit };
  const byNumber = indexByNumber(logs);
  return habit.kind === 'weekly'
    ? weeklyStreak(habit, byNumber, first, last)
    : dailyStreak(habit, byNumber, first, last);
}

function dailyStreak(habit: StreakHabit, logs: Map<number, LogStatus>, first: number, last: number): Streak {
  const quit = habit.kind === 'quit';
  let run = 0;
  let best = 0;
  for (let n = first; n <= last; n += 1) {
    const status = logs.get(n);
    if (quit && status === 'slipped') {
      run = 0;
      continue;
    }
    if (!habit.weekdays.includes(weekdayOfNumber(n))) continue;
    if (n === last && status !== 'done') break;
    run = quit || status === 'done' ? run + 1 : 0;
    if (run > best) best = run;
  }
  return { current: run, best, unit: 'days' };
}

function weeklyStreak(habit: StreakHabit, logs: Map<number, LogStatus>, first: number, last: number): Streak {
  const currentWeek = isoWeekStartNumber(last);
  let run = 0;
  let best = 0;
  for (let week = isoWeekStartNumber(first); week <= currentWeek; week += 7) {
    const met = checksInWeek(logs, week) >= habit.target;
    if (week === currentWeek && !met) break;
    run = met ? run + 1 : 0;
    if (run > best) best = run;
  }
  return { current: run, best, unit: 'weeks' };
}

function checksInWeek(logs: Map<number, LogStatus>, weekStart: number): number {
  let count = 0;
  for (let n = weekStart; n < weekStart + 7; n += 1) {
    if (logs.get(n) === 'done') count += 1;
  }
  return count;
}

/** Checks of a weekly habit in the ISO week that contains `day`. */
export function weekCount(logs: HabitLogs, day: Day): number {
  return checksInWeek(indexByNumber(logs), isoWeekStartNumber(dayNumber(day)));
}

/**
 * The day a weekly habit earns its XP in the ISO week of `day`: the day of the check that reached the
 * target, or `null` while the target is not reached. Derived from the logs alone, so awarding and undoing
 * always agree on which ledger row belongs to the week.
 */
export function weeklyAwardDay(logs: HabitLogs, day: Day, target: number): Day | null {
  const start = isoWeekStartNumber(dayNumber(day));
  const checked = [...logs]
    .filter(([logDay, status]) => {
      const n = dayNumber(logDay);
      return status === 'done' && n >= start && n < start + 7;
    })
    .map(([logDay]) => logDay)
    .sort();
  return checked[target - 1] ?? null;
}

// ---------------------------------------------------------------------------------------------------
// The recent days of one habit

/** How many days the strip next to a habit shows, today included. */
export const RECENT_DAYS = 14;

export interface RecentDay {
  day: Day;
  status: DayStatus;
  /** The habit is expected on this weekday and had already started. */
  scheduled: boolean;
}

/**
 * The last `count` days ending today, oldest first, read with the rules the streak uses, so the strip
 * and the number next to it never disagree:
 * - the status is what the log says, `pending` without one;
 * - quit: a scheduled day that is over and has no answer was held (`done`); today stays `pending` until
 *   it is answered;
 * - weekly: each check is a `done` day; the week as a whole is judged by `weekCount`, not here.
 */
export function recentDays(
  habit: StreakHabit,
  logs: HabitLogs,
  today: Day,
  count: number = RECENT_DAYS,
): RecentDay[] {
  const last = dayNumber(today);
  const days: RecentDay[] = [];
  for (let n = last - count + 1; n <= last; n += 1) {
    const day = dayFromNumber(n);
    const scheduled = isScheduledOn(habit, day);
    const logged = logs.get(day);
    const held = habit.kind === 'quit' && scheduled && n < last;
    days.push({ day, status: logged ?? (held ? 'done' : 'pending'), scheduled });
  }
  return days;
}

// ---------------------------------------------------------------------------------------------------
// The day as a whole

export interface DayHabit extends HabitSchedule {
  kind: HabitKind;
}

export interface DaySummary {
  /** Habits expected on the day (weekly habits excluded). */
  scheduled: number;
  done: number;
  /** Every scheduled habit done, and at least one scheduled. */
  perfectDay: boolean;
}

export function summarizeDay(
  entries: ReadonlyArray<{ habit: DayHabit; status: DayStatus }>,
  day: Day,
): DaySummary {
  let scheduled = 0;
  let done = 0;
  for (const { habit, status } of entries) {
    if (!countsTowardDay(habit.kind) || !isScheduledOn(habit, day)) continue;
    scheduled += 1;
    if (status === 'done') done += 1;
  }
  return { scheduled, done, perfectDay: scheduled > 0 && done === scheduled };
}

/** True when at least one habit is expected on `day`; a day with none cannot break a day streak. */
export function hasScheduledHabits(habits: ReadonlyArray<DayHabit>, day: Day): boolean {
  return habits.some((habit) => countsTowardDay(habit.kind) && isScheduledOn(habit, day));
}

/**
 * Consecutive perfect days ending today. Today does not break the run while it is open, and neither does
 * a day on which nothing was scheduled.
 */
export function perfectDayStreak(
  perfectDays: ReadonlySet<Day>,
  today: Day,
  isExpected: (day: Day) => boolean,
  lookbackDays = 730,
): number {
  const last = dayNumber(today);
  let streak = 0;
  for (let n = last; n >= last - lookbackDays; n -= 1) {
    const day = dayFromNumber(n);
    if (perfectDays.has(day)) streak += 1;
    else if (n !== last && isExpected(day)) break;
  }
  return streak;
}
