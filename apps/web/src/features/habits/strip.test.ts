import { addDays, isScheduledOn } from '@ascend/domain';
import { describe, expect, it } from 'vitest';
import type { Habit } from '@/api/types';
import { dayStrip } from './strip';

// 2026-11-30 is a Monday.
const TODAY = '2026-11-30';

type Status = Habit['recentDays'][number]['status'];

/** A habit whose last 14 days carry the given statuses by day (`pending` otherwise), as the API sends them. */
function habit(partial: Partial<Habit>, statuses: Record<string, Status> = {}): Habit {
  const base = {
    id: 'h',
    name: 'Habit',
    detail: '',
    unit: null,
    lifeAreaId: null,
    goalId: null,
    xp: 10,
    icon: 'check',
    kind: 'build' as const,
    target: 1,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    systemKey: null,
    startedOn: '2026-01-01',
    archivedAt: null,
    position: 0,
    streak: { current: 0, best: 0, unit: 'days' as const },
    ...partial,
  };
  const recentDays = Array.from({ length: 14 }, (_, index) => {
    const day = addDays(TODAY, index - 13);
    return { day, status: statuses[day] ?? ('pending' as const), scheduled: isScheduledOn(base, day) };
  });
  return { ...base, recentDays };
}

const marks = (...args: Parameters<typeof dayStrip>) => dayStrip(...args).map((day) => day.mark);

describe('dayStrip', () => {
  it('covers 14 days, oldest first, ending today', () => {
    const strip = dayStrip(habit({}), TODAY);
    expect(strip).toHaveLength(14);
    expect(strip[0]?.day).toBe('2026-11-17');
    expect(strip[13]?.day).toBe(TODAY);
  });

  it('draws what was logged: done days, missed days (a partial one included) and today still open', () => {
    const result = marks(
      habit({}, { '2026-11-26': 'partial', '2026-11-27': 'done', '2026-11-29': 'done' }),
      TODAY,
    );
    expect(result.slice(-5)).toEqual(['missed', 'done', 'missed', 'done', 'pending']);
    // Days older than the last run are known too: nothing is drawn as a guess.
    expect(result.slice(0, 9).every((mark) => mark === 'missed')).toBe(true);
  });

  it('lets the cached Today answer for today, so a tap moves the last dot at once', () => {
    const logged = habit({}, { '2026-11-29': 'done' });
    expect(marks(logged, TODAY, { status: 'done' }).slice(-2)).toEqual(['done', 'done']);
    const stale = habit({}, { [TODAY]: 'done' });
    expect(marks(stale, TODAY, { status: 'pending' }).at(-1)).toBe('pending');
    expect(marks(stale, TODAY).at(-1)).toBe('done');
  });

  it('shows days off as off, whatever they hold', () => {
    const weekdays = habit({ weekdays: [1, 2, 3, 4, 5] }, { '2026-11-26': 'done', '2026-11-27': 'done' });
    // Mon (today), Sun off, Sat off, Fri done, Thu done, Wed missed.
    expect(marks(weekdays, TODAY).slice(-6)).toEqual(['missed', 'done', 'done', 'off', 'off', 'pending']);
  });

  it('marks the days before the habit existed', () => {
    const result = marks(habit({ startedOn: '2026-11-28' }, { '2026-11-28': 'done', '2026-11-29': 'done' }), TODAY);
    expect(result.slice(-4)).toEqual(['before', 'done', 'done', 'pending']);
  });

  it('shows a slip for quit habits, today or in the past', () => {
    const quit = habit(
      { kind: 'quit' },
      { '2026-11-27': 'slipped', '2026-11-28': 'done', '2026-11-29': 'done' },
    );
    expect(marks(quit, TODAY, { status: 'slipped' }).at(-1)).toBe('slipped');
    expect(marks(quit, TODAY, { status: 'pending' }).slice(-4)).toEqual([
      'slipped',
      'done',
      'done',
      'pending',
    ]);
  });

  it('draws nothing, rather than failing, for a habit cached before the API sent the days', () => {
    const old = { ...habit({}), recentDays: undefined } as unknown as Habit;
    expect(dayStrip(old, TODAY)).toEqual([]);
  });
});
