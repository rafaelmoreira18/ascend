import { formatDay } from '@/lib/format';

/** `2026-11-03` -> "Nov 3". */
export const shortDay = (day: string, locale: string): string =>
  formatDay(day, locale, { month: 'short', day: 'numeric' });

/** `2026-11-03` -> "Tue, Nov 3". */
export const weekDay = (day: string, locale: string): string =>
  formatDay(day, locale, { weekday: 'short', month: 'short', day: 'numeric' });

/** `2026-11` -> "Nov". */
export const shortMonth = (month: string, locale: string): string =>
  formatDay(`${month}-01`, locale, { month: 'short' });

/** A number with at most one decimal, in the user's locale ("7.3", "7,3"). */
export const decimal = (value: number, locale: string): string =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);

/** Full weekday names starting on Sunday (index 0), as the API numbers weekdays. */
export function longWeekdays(locale: string): string[] {
  const format = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' });
  // 2023-01-01 was a Sunday.
  return Array.from({ length: 7 }, (_, index) => format.format(new Date(Date.UTC(2023, 0, 1 + index, 12))));
}
