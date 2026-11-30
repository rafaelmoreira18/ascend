/** Locale-aware formatting helpers. Components never build number or date strings by hand. */

export function formatNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
}

/** `2026-11-30` -> "Monday, November 30" in the given locale. The ISO day is parsed as a local calendar date. */
export function formatDay(day: string, locale: string, options?: Intl.DateTimeFormatOptions): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    ...(options ?? { weekday: 'long', month: 'long', day: 'numeric' }),
  }).format(date);
}

/** One-letter weekday labels starting on Sunday (index 0), as the API's `weekdays` array is indexed. */
export function weekdayLabels(locale: string, width: 'narrow' | 'short' = 'narrow'): string[] {
  const format = new Intl.DateTimeFormat(locale, { weekday: width, timeZone: 'UTC' });
  // 2023-01-01 was a Sunday.
  return Array.from({ length: 7 }, (_, i) => format.format(new Date(Date.UTC(2023, 0, 1 + i, 12))));
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}
