/** Formatting of times and dates for the Learn tab. Numbers only: the words come from the dictionaries. */

/** Playhead time: `4:07`, `1:02:03`. Always shows minutes, hours only when there are any. */
export function formatClock(seconds: number): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

/** A length split for a sentence: `{ hours: 1, minutes: 12 }`. Under a minute counts as one minute. */
export function durationParts(seconds: number): { hours: number; minutes: number } {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

/** Which dictionary entry describes a length, and its values. */
export function durationLabel(seconds: number): { key: 'hm' | 'h' | 'm'; hours: number; minutes: number } {
  const { hours, minutes } = durationParts(seconds);
  return { key: hours > 0 ? (minutes > 0 ? 'hm' : 'h') : 'm', hours, minutes };
}

/** 0..1 of an episode already played; 0 when the duration is unknown. */
export function playedFraction(positionSeconds: number, durationSeconds: number): number {
  if (!(durationSeconds > 0)) return 0;
  return Math.min(1, Math.max(0, positionSeconds / durationSeconds));
}

/**
 * When an episode came out, the way a feed reader says it: "today", "yesterday", a weekday within the
 * week, then a date (with the year only when it is not this one).
 */
export function publishedLabel(
  iso: string | null,
  locale: string,
  now: Date = new Date(),
): { kind: 'today' | 'yesterday' | 'date' | 'unknown'; text: string } {
  if (!iso) return { kind: 'unknown', text: '' };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { kind: 'unknown', text: '' };
  const startOfDay = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days === 0) return { kind: 'today', text: '' };
  if (days === 1) return { kind: 'yesterday', text: '' };
  if (days > 1 && days < 7) {
    return { kind: 'date', text: new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(date) };
  }
  const sameYear = date.getFullYear() === now.getFullYear();
  return {
    kind: 'date',
    text: new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      ...(sameYear ? {} : { year: 'numeric' }),
    }).format(date),
  };
}

/** Artwork of the directory comes in any square size: the size is part of the file name. */
export function artworkAt(url: string | null, size: number): string | null {
  if (!url) return null;
  return url.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/, `/${size}x${size}bb.$1`);
}
