import { describe, expect, it } from 'vitest';
import {
  addDays,
  dayOf,
  daysBetween,
  eachDay,
  isDay,
  isValidTimeZone,
  isWritableDay,
  isoWeek,
  isoWeekKey,
  isoWeekStart,
  weekdayOf,
} from './day.js';

describe('isDay', () => {
  it('accepts real calendar dates only', () => {
    expect(isDay('2026-11-30')).toBe(true);
    expect(isDay('2024-02-29')).toBe(true);
    expect(isDay('2026-02-29')).toBe(false);
    expect(isDay('2026-13-01')).toBe(false);
    expect(isDay('2026-1-1')).toBe(false);
    expect(isDay('2026-11-30T00:00:00Z')).toBe(false);
    expect(isDay(20261130)).toBe(false);
    expect(isDay(null)).toBe(false);
  });
});

describe('calendar arithmetic', () => {
  it('adds days across months, years and leap days', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(addDays('2026-11-30', -90)).toBe('2026-09-01');
  });

  it('is not disturbed by daylight saving changes', () => {
    // Clocks change in Europe on 2026-03-29 and in the United States on 2026-11-01.
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(daysBetween('2026-10-31', '2026-11-02')).toBe(2);
  });

  it('counts whole days in both directions', () => {
    expect(daysBetween('2026-11-23', '2026-11-30')).toBe(7);
    expect(daysBetween('2026-11-30', '2026-11-23')).toBe(-7);
    expect(daysBetween('2026-11-30', '2026-11-30')).toBe(0);
  });

  it('knows the weekday with Sunday as 0', () => {
    expect(weekdayOf('2026-11-29')).toBe(0);
    expect(weekdayOf('2026-11-30')).toBe(1);
    expect(weekdayOf('2026-12-05')).toBe(6);
    expect(weekdayOf('1969-12-31')).toBe(3);
  });

  it('lists every day of a range, both ends included', () => {
    expect(eachDay('2026-11-29', '2026-12-01')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01']);
    expect(eachDay('2026-12-01', '2026-11-29')).toEqual([]);
  });
});

describe('ISO weeks', () => {
  it('start on Monday', () => {
    expect(isoWeekStart('2026-11-30')).toBe('2026-11-30');
    expect(isoWeekStart('2026-12-06')).toBe('2026-11-30');
    expect(isoWeekStart('2026-11-29')).toBe('2026-11-23');
  });

  it('number weeks by the year of their Thursday', () => {
    expect(isoWeek('2026-11-30')).toEqual({ year: 2026, week: 49 });
    expect(isoWeek('2026-01-01')).toEqual({ year: 2026, week: 1 });
    expect(isoWeek('2027-01-01')).toEqual({ year: 2026, week: 53 });
    expect(isoWeek('2024-12-30')).toEqual({ year: 2025, week: 1 });
    expect(isoWeek('2021-01-03')).toEqual({ year: 2020, week: 53 });
    expect(isoWeekKey('2026-01-05')).toBe('2026-W02');
  });
});

describe('dayOf', () => {
  const instant = new Date('2026-12-01T01:30:00Z');

  it('gives the calendar day of an instant in a time zone', () => {
    expect(dayOf(instant, 'UTC')).toBe('2026-12-01');
    expect(dayOf(instant, 'America/Sao_Paulo')).toBe('2026-11-30');
    expect(dayOf(instant, 'Asia/Tokyo')).toBe('2026-12-01');
    expect(dayOf(new Date('2026-11-30T11:00:00Z'), 'Pacific/Kiritimati')).toBe('2026-12-01');
  });

  it('validates IANA names', () => {
    expect(isValidTimeZone('America/Sao_Paulo')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
    expect(isValidTimeZone(undefined)).toBe(false);
  });
});

describe('isWritableDay', () => {
  it('accepts from seven days back to tomorrow', () => {
    const today = '2026-11-30';
    expect(isWritableDay('2026-11-30', today)).toBe(true);
    expect(isWritableDay('2026-12-01', today)).toBe(true);
    expect(isWritableDay('2026-11-23', today)).toBe(true);
    expect(isWritableDay('2026-11-22', today)).toBe(false);
    expect(isWritableDay('2026-12-02', today)).toBe(false);
  });
});
