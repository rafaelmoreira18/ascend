import { XP, levelThreshold, progressFor } from '@ascend/domain';
import { describe, expect, it } from 'vitest';
import { sampleToday } from '@/features/styleguide/samples';
import { applyLog } from './optimistic';

describe('applyLog', () => {
  it('checks a build habit: status, streak, day ring and XP move together', () => {
    const today = sampleToday();
    const outcome = applyLog(today, 'h1', { status: 'done' });
    expect(outcome?.habit.today.status).toBe('done');
    expect(outcome?.habit.streak.current).toBe(7);
    expect(outcome?.today.summary).toMatchObject({ scheduled: 4, done: 1, perfectDay: false });
    expect(outcome?.xpDelta).toBe(10);
    expect(outcome?.today.progress.xp).toBe(today.progress.xp + 10);
    expect(outcome?.completed).toBe(true);
  });

  it('undoing a check gives the XP and the streak day back', () => {
    const checked = applyLog(sampleToday(), 'h1', { status: 'done' })!.today;
    const undone = applyLog(checked, 'h1', { status: 'clear' })!;
    expect(undone.xpDelta).toBe(-10);
    expect(undone.habit.streak.current).toBe(6);
    expect(undone.habit.today.status).toBe('pending');
  });

  it('a count below the target is partial and earns nothing; reaching it completes the habit', () => {
    const partial = applyLog(sampleToday(), 'h3', { value: 7 })!;
    expect(partial.habit.today).toMatchObject({ status: 'partial', value: 7 });
    expect(partial.xpDelta).toBe(0);
    const done = applyLog(partial.today, 'h3', { value: 8 })!;
    expect(done.habit.today.status).toBe('done');
    expect(done.xpDelta).toBe(10);
  });

  it('a slip on a quit habit resets its streak', () => {
    const outcome = applyLog(sampleToday(), 'h2', { status: 'slipped' })!;
    expect(outcome.habit.today.status).toBe('slipped');
    expect(outcome.habit.streak.current).toBe(0);
    expect(outcome.slipped).toBe(true);
    expect(outcome.xpDelta).toBe(0);
  });

  it('weekly habits stay out of the day ring and earn XP when the week reaches the target', () => {
    const first = applyLog(sampleToday(), 'h5', { status: 'done' })!;
    expect(first.habit.today.weekCount).toBe(2);
    expect(first.xpDelta).toBe(0);
    expect(first.today.summary.scheduled).toBe(4);

    const today = sampleToday();
    today.habits = today.habits.map((habit) =>
      habit.id === 'h5' ? { ...habit, today: { ...habit.today, weekCount: 2 } } : habit,
    );
    const reached = applyLog(today, 'h5', { status: 'done' })!;
    expect(reached.xpDelta).toBe(15);
    expect(reached.habit.streak.current).toBe(7);
  });

  it('completing the last scheduled habit makes the day perfect and adds the bonus', () => {
    let today = sampleToday();
    for (const [id, input] of [
      ['h1', { status: 'done' }],
      ['h2', { status: 'done' }],
      ['h3', { value: 8 }],
    ] as const) {
      today = applyLog(today, id, input)!.today;
    }
    const last = applyLog(today, 'h4', { value: 30 })!;
    expect(last.perfectDayGained).toBe(true);
    expect(last.today.summary).toMatchObject({ done: 4, perfectDay: true, dayStreak: 4 });
    expect(last.xpDelta).toBe(15 + XP.perfectDay);
  });

  it('reports a level-up when the XP crosses the threshold', () => {
    const today = sampleToday();
    today.progress = progressFor(levelThreshold(4) - 5);
    const outcome = applyLog(today, 'h1', { status: 'done' })!;
    expect(outcome.leveledUp).toBe(true);
    expect(outcome.today.progress.level).toBe(4);
  });

  it('refuses an input the kind does not accept', () => {
    expect(applyLog(sampleToday(), 'h1', { status: 'slipped' })).toBeNull();
    expect(applyLog(sampleToday(), 'h3', { status: 'slipped' })).toBeNull();
    expect(applyLog(sampleToday(), 'missing', { status: 'done' })).toBeNull();
  });
});
