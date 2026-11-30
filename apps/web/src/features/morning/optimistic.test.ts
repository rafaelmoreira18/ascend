import { XP, levelThreshold, progressFor } from '@ascend/domain';
import { describe, expect, it } from 'vitest';
import type { Today, TodayHabit } from '@/api/types';
import { sampleToday } from '@/features/styleguide/samples';
import { applyMorningCompleted } from './optimistic';

/** The sample day with its first habit turned into the `morning` system habit (worth no XP by itself). */
function dayWithMorningHabit(patch: (habits: TodayHabit[]) => TodayHabit[] = (habits) => habits): Today {
  const today = sampleToday();
  const [first, ...rest] = today.habits;
  const morning: TodayHabit = {
    ...(first as TodayHabit),
    systemKey: 'morning',
    kind: 'build',
    xp: 0,
    today: { ...(first as TodayHabit).today, status: 'pending', value: 0, xpAwarded: 0, scheduled: true },
  };
  return { ...today, morning: { completed: false }, habits: patch([morning, ...rest]) };
}

describe('applyMorningCompleted', () => {
  const fallback = progressFor(1000);

  it('marks the session and the morning habit done and adds the session XP once', () => {
    const today = dayWithMorningHabit();
    const outcome = applyMorningCompleted(today, fallback);
    expect(outcome.xpDelta).toBe(XP.morning);
    expect(outcome.today?.morning.completed).toBe(true);
    expect(outcome.today?.habits[0]?.today.status).toBe('done');
    expect(outcome.today?.summary.done).toBe(today.summary.done + 1);
    expect(outcome.progress.xp).toBe(today.progress.xp + XP.morning);
    expect(outcome.today?.progress).toEqual(outcome.progress);
    expect(outcome.perfectDayGained).toBe(false);

    // Finishing again changes nothing.
    const again = applyMorningCompleted(outcome.today ?? undefined, fallback);
    expect(again.xpDelta).toBe(0);
    expect(again.today).toBe(outcome.today);
  });

  it('adds the perfect-day bonus when the morning habit was the last one open', () => {
    const today = dayWithMorningHabit((habits) =>
      habits.map((habit, index) =>
        index === 0 || habit.kind === 'weekly' || !habit.today.scheduled
          ? habit
          : { ...habit, today: { ...habit.today, status: 'done' as const } },
      ),
    );
    const counted = today.habits.filter((habit) => habit.kind !== 'weekly' && habit.today.scheduled).length;
    const prepared: Today = {
      ...today,
      summary: { ...today.summary, scheduled: counted, done: counted - 1, perfectDay: false },
    };
    const outcome = applyMorningCompleted(prepared, fallback);
    expect(outcome.perfectDayGained).toBe(true);
    expect(outcome.xpDelta).toBe(XP.morning + XP.perfectDay);
    expect(outcome.today?.summary.perfectDay).toBe(true);
  });

  it('still awards the session when the habit is archived, already done or absent', () => {
    const archived = dayWithMorningHabit((habits) =>
      habits.map((habit, index) =>
        index === 0 ? { ...habit, archivedAt: '2026-11-01T00:00:00.000Z' } : habit,
      ),
    );
    expect(applyMorningCompleted(archived, fallback)).toMatchObject({
      xpDelta: XP.morning,
      perfectDayGained: false,
    });
    expect(applyMorningCompleted(archived, fallback).today?.habits[0]?.today.status).toBe('pending');

    const absent = dayWithMorningHabit((habits) => habits.slice(1));
    expect(applyMorningCompleted(absent, fallback).xpDelta).toBe(XP.morning);
  });

  it('reports a level-up, and works from the account progress when the day is not cached', () => {
    const edge = progressFor(levelThreshold(3) - 5);
    const outcome = applyMorningCompleted(undefined, edge);
    expect(outcome).toMatchObject({ today: null, xpDelta: XP.morning, leveledUp: true });
    expect(outcome.progress.level).toBe(3);
    expect(applyMorningCompleted(undefined, fallback).leveledUp).toBe(false);
  });
});
