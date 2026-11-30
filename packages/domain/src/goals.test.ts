import { describe, expect, it } from 'vitest';
import type { Day } from './day.js';
import { addDays } from './day.js';
import { averageRate, completionRate, daysLeft, goalProgress, goalTransition, moveItem } from './goals.js';
import type { LogStatus } from './habits.js';

describe('goalProgress', () => {
  it('is done over total, and 0 without tasks', () => {
    expect(goalProgress(0, 0)).toBe(0);
    expect(goalProgress(3, 4)).toBe(0.75);
    expect(goalProgress(5, 5)).toBe(1);
  });
});

describe('daysLeft', () => {
  it('counts calendar days to the target', () => {
    expect(daysLeft('2026-12-10', '2026-11-30')).toBe(10);
    expect(daysLeft('2026-11-30', '2026-11-30')).toBe(0);
    expect(daysLeft('2026-11-28', '2026-11-30')).toBe(-2);
    expect(daysLeft(null, '2026-11-30')).toBeNull();
  });
});

describe('goalTransition', () => {
  it('moves an active goal anywhere and reopens the others', () => {
    expect(goalTransition('active', 'achieve')).toEqual({ to: 'achieved' });
    expect(goalTransition('active', 'archive')).toEqual({ to: 'archived' });
    expect(goalTransition('achieved', 'reopen')).toEqual({ to: 'active' });
    expect(goalTransition('archived', 'reopen')).toEqual({ to: 'active' });
  });

  it('treats a repeated request as done and refuses to skip the reopening', () => {
    expect(goalTransition('achieved', 'achieve')).toBe('same');
    expect(goalTransition('active', 'reopen')).toBe('same');
    expect(goalTransition('archived', 'achieve')).toBe('refused');
    expect(goalTransition('achieved', 'archive')).toBe('refused');
  });
});

describe('completionRate', () => {
  // A Monday.
  const today: Day = '2026-11-30';
  const logs = (entries: Array<[number, LogStatus]>) =>
    new Map(entries.map(([offset, status]) => [addDays(today, offset), status]));
  const daily = { kind: 'build' as const, target: 1, weekdays: [0, 1, 2, 3, 4, 5, 6] };

  it('is null when nothing was expected yet', () => {
    expect(completionRate({ ...daily, startedOn: today }, new Map(), today)).toBeNull();
  });

  it('counts done days over scheduled days and leaves an open today out', () => {
    const habit = { ...daily, startedOn: addDays(today, -4) };
    expect(
      completionRate(
        habit,
        logs([
          [-4, 'done'],
          [-3, 'done'],
          [-1, 'partial'],
        ]),
        today,
      ),
    ).toBe(0.5);
    expect(
      completionRate(
        habit,
        logs([
          [-4, 'done'],
          [-3, 'done'],
          [0, 'done'],
        ]),
        today,
      ),
    ).toBe(0.6);
  });

  it('only looks at the window and at scheduled weekdays', () => {
    const weekdaysOnly = { ...daily, weekdays: [1, 2, 3, 4, 5], startedOn: addDays(today, -200) };
    // 30 days ending on a Monday hold 20 weekdays before today.
    const rate = completionRate(
      weekdaysOnly,
      logs([
        [-3, 'done'],
        [-40, 'done'],
      ]),
      today,
    );
    expect(rate).toBeCloseTo(1 / 20);
  });

  it('holds a quit habit on every finished day without a slip', () => {
    const quit = {
      kind: 'quit' as const,
      target: 1,
      weekdays: daily.weekdays,
      startedOn: addDays(today, -10),
    };
    expect(completionRate(quit, logs([[-2, 'slipped']]), today)).toBe(0.9);
  });

  it('judges a weekly habit by its weeks, leaving the open week out until it is won', () => {
    const weekly = {
      kind: 'weekly' as const,
      target: 2,
      weekdays: daily.weekdays,
      startedOn: addDays(today, -14),
    };
    const twoWeeks = logs([
      [-14, 'done'],
      [-12, 'done'],
      [-6, 'done'],
    ]);
    expect(completionRate(weekly, twoWeeks, today)).toBe(0.5);
    expect(
      completionRate(
        { ...weekly, target: 1 },
        logs([
          [-14, 'done'],
          [0, 'done'],
        ]),
        today,
      ),
    ).toBeCloseTo(2 / 3);
  });
});

describe('averageRate', () => {
  it('averages what is known', () => {
    expect(averageRate([0.5, null, 1])).toBe(0.75);
    expect(averageRate([null])).toBeNull();
    expect(averageRate([])).toBeNull();
  });
});

describe('moveItem', () => {
  it('moves one element and clamps the indexes', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveItem(['a', 'b', 'c'], 1, 99)).toEqual(['a', 'c', 'b']);
    expect(moveItem([], 0, 1)).toEqual([]);
  });
});
