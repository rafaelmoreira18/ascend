import { describe, expect, it } from 'vitest';
import { artworkAt, durationLabel, formatClock, playedFraction, publishedLabel } from './format';

describe('formatClock', () => {
  it('shows minutes and seconds, and hours only when needed', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(7)).toBe('0:07');
    expect(formatClock(247)).toBe('4:07');
    expect(formatClock(3723)).toBe('1:02:03');
    expect(formatClock(36_000)).toBe('10:00:00');
    expect(formatClock(59.9)).toBe('0:59');
  });

  it('is zero for what is not a time', () => {
    expect(formatClock(Number.NaN)).toBe('0:00');
    expect(formatClock(-5)).toBe('0:00');
    expect(formatClock(Number.POSITIVE_INFINITY)).toBe('0:00');
  });
});

describe('durationLabel', () => {
  it('picks the sentence for the length', () => {
    expect(durationLabel(20)).toEqual({ key: 'm', hours: 0, minutes: 1 });
    expect(durationLabel(492)).toEqual({ key: 'm', hours: 0, minutes: 8 });
    expect(durationLabel(3600)).toEqual({ key: 'h', hours: 1, minutes: 0 });
    expect(durationLabel(7629)).toEqual({ key: 'hm', hours: 2, minutes: 7 });
  });
});

describe('playedFraction', () => {
  it('stays between 0 and 1 and is 0 for an unknown duration', () => {
    expect(playedFraction(450, 900)).toBe(0.5);
    expect(playedFraction(1000, 900)).toBe(1);
    expect(playedFraction(-1, 900)).toBe(0);
    expect(playedFraction(100, 0)).toBe(0);
  });
});

describe('publishedLabel', () => {
  const now = new Date(2026, 10, 30, 10, 0, 0);
  const at = (year: number, month: number, day: number, hour = 9) =>
    new Date(year, month, day, hour).toISOString();

  it('says today and yesterday by the calendar, not by 24 hours', () => {
    expect(publishedLabel(at(2026, 10, 30, 1), 'en', now).kind).toBe('today');
    expect(publishedLabel(at(2026, 10, 29, 23), 'en', now).kind).toBe('yesterday');
  });

  it('names the weekday inside the week and the date after it', () => {
    expect(publishedLabel(at(2026, 10, 26), 'en', now)).toEqual({ kind: 'date', text: 'Thursday' });
    expect(publishedLabel(at(2026, 10, 2), 'en', now)).toEqual({ kind: 'date', text: 'Nov 2' });
    expect(publishedLabel(at(2025, 2, 9), 'en', now)).toEqual({ kind: 'date', text: 'Mar 9, 2025' });
    expect(publishedLabel(at(2026, 10, 2), 'pt-BR', now).text).toMatch(/^2 de nov/);
  });

  it('is unknown without a date', () => {
    expect(publishedLabel(null, 'en', now).kind).toBe('unknown');
    expect(publishedLabel('not a date', 'en', now).kind).toBe('unknown');
  });
});

describe('artworkAt', () => {
  it('asks the directory for the size the screen needs', () => {
    const url = 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts/v4/aa/bb/mza_1.jpeg/600x600bb.jpg';
    expect(artworkAt(url, 160)).toBe(
      'https://is1-ssl.mzstatic.com/image/thumb/Podcasts/v4/aa/bb/mza_1.jpeg/160x160bb.jpg',
    );
  });

  it('leaves other URLs alone', () => {
    expect(artworkAt('https://cdn.example.com/cover.jpg', 160)).toBe('https://cdn.example.com/cover.jpg');
    expect(artworkAt(null, 160)).toBeNull();
  });
});
