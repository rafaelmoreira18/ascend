const MAX_DURATION_SECONDS = 48 * 60 * 60;

/**
 * `itunes:duration` is written in every way imaginable: seconds (`3723`), `HH:MM:SS`, `MM:SS`, with
 * fractions (`3723.5`, `1:02:03.250`), and now and then ISO 8601 (`PT1H2M3S`). Anything else, or a
 * value that cannot be an episode, is "unknown": the player learns the duration from the audio.
 */
export function parseDuration(raw: unknown): number | null {
  if (typeof raw === 'number') return clamp(raw);
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value) return null;

  if (/^\d+(\.\d+)?$/.test(value)) return clamp(Number(value));

  if (/^\d+(:\d{1,2}){1,2}(\.\d+)?$/.test(value)) {
    const parts = value.split(':').map(Number);
    const seconds = parts.reduce((total, part) => total * 60 + part, 0);
    return clamp(seconds);
  }

  const iso = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i.exec(value);
  if (iso && (iso[1] || iso[2] || iso[3])) {
    return clamp(Number(iso[1] ?? 0) * 3600 + Number(iso[2] ?? 0) * 60 + Number(iso[3] ?? 0));
  }
  return null;
}

function clamp(seconds: number): number | null {
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > MAX_DURATION_SECONDS) return null;
  return Math.round(seconds);
}
