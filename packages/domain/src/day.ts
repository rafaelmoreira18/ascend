/**
 * A day is an ISO date string (`2026-11-30`) in the user's time zone. All arithmetic happens on the
 * calendar (UTC midnight of that date), never on local instants, so daylight saving never shifts a day.
 */
export type Day = string;

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/** Days since 1970-01-01. The integer form is what the streak loops iterate on. */
export function dayNumber(day: Day): number {
  const match = DAY_PATTERN.exec(day);
  if (!match) throw new RangeError(`Invalid day: ${day}`);
  return Math.round(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / MS_PER_DAY);
}

export function dayFromNumber(n: number): Day {
  return new Date(n * MS_PER_DAY).toISOString().slice(0, 10);
}

/** True only for a real calendar date written as `YYYY-MM-DD` (rejects `2026-02-30`). */
export function isDay(value: unknown): value is Day {
  if (typeof value !== 'string' || !DAY_PATTERN.test(value)) return false;
  return dayFromNumber(dayNumber(value)) === value;
}

export function addDays(day: Day, amount: number): Day {
  return dayFromNumber(dayNumber(day) + amount);
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: Day, to: Day): number {
  return dayNumber(to) - dayNumber(from);
}

/** 0 = Sunday ... 6 = Saturday, the same numbering `habits.weekdays` uses. */
export function weekdayOf(day: Day): number {
  return weekdayOfNumber(dayNumber(day));
}

/** 1970-01-01 was a Thursday. */
export function weekdayOfNumber(n: number): number {
  return (((n + 4) % 7) + 7) % 7;
}

/** Every day from `from` to `to`, both included. Empty when `to` is before `from`. */
export function eachDay(from: Day, to: Day): Day[] {
  const start = dayNumber(from);
  const end = dayNumber(to);
  const days: Day[] = [];
  for (let n = start; n <= end; n += 1) days.push(dayFromNumber(n));
  return days;
}

/** Monday of the ISO week that contains `day`. */
export function isoWeekStart(day: Day): Day {
  return dayFromNumber(isoWeekStartNumber(dayNumber(day)));
}

export function isoWeekStartNumber(n: number): number {
  return n - ((weekdayOfNumber(n) + 6) % 7);
}

/** ISO-8601 week: weeks start on Monday and week 1 is the one that contains the first Thursday. */
export function isoWeek(day: Day): { year: number; week: number } {
  const thursday = isoWeekStartNumber(dayNumber(day)) + 3;
  const year = Number(dayFromNumber(thursday).slice(0, 4));
  const firstDayOfYear = dayNumber(`${year}-01-01`);
  return { year, week: Math.floor((thursday - firstDayOfYear) / 7) + 1 };
}

/** `2026-W49`: sortable and stable, used as a grouping key. */
export function isoWeekKey(day: Day): string {
  const { year, week } = isoWeek(day);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/** The calendar day an instant falls on for someone living in `timeZone` (IANA name). */
export function dayOf(instant: Date, timeZone: string): Day {
  const parts: Record<string, string> = {};
  for (const part of formatterFor(timeZone).formatToParts(instant)) parts[part.type] = part.value;
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function isValidTimeZone(timeZone: unknown): timeZone is string {
  if (typeof timeZone !== 'string' || timeZone.length === 0 || timeZone.length > 64) return false;
  try {
    formatterFor(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** The client names the day it writes to; the server accepts a week back (offline queue) to tomorrow. */
export const WRITABLE_DAYS_BACK = 7;
export const WRITABLE_DAYS_AHEAD = 1;

export function isWritableDay(day: Day, today: Day): boolean {
  const distance = daysBetween(today, day);
  return distance >= -WRITABLE_DAYS_BACK && distance <= WRITABLE_DAYS_AHEAD;
}
