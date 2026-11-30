import { XP, levelThreshold, progressFor } from '@ascend/domain';
import { describe, expect, it } from 'vitest';
import { sampleToday } from '@/features/styleguide/samples';
import { detail, goal, task } from './fixtures.test-support';
import {
  progressAfterTask,
  reorderInDetail,
  toggleInDetail,
  toggleInList,
  toggleInToday,
} from './optimistic';

const NOW = '2026-11-30T15:00:00.000Z';
const DAY = '2026-11-30';

describe('toggleInDetail', () => {
  const before = detail([task('a'), task('b', { doneAt: NOW, doneOn: DAY }), task('c'), task('d')]);

  it('checks a task: the day it was done on, the counter and the progress move together', () => {
    const after = toggleInDetail(before, 'a', true, DAY, NOW);
    expect(after.tasks[0]).toMatchObject({ doneAt: NOW, doneOn: DAY });
    expect(after).toMatchObject({ taskDone: 2, taskTotal: 4, progress: 0.5 });
  });

  it('unchecks a task and gives the progress back', () => {
    const after = toggleInDetail(before, 'b', false, DAY, NOW);
    expect(after.tasks[1]).toMatchObject({ doneAt: null, doneOn: null });
    expect(after).toMatchObject({ taskDone: 0, progress: 0 });
  });

  it('changes nothing for a task that is already there, or unknown', () => {
    expect(toggleInDetail(before, 'b', true, DAY, NOW)).toBe(before);
    expect(toggleInDetail(before, 'zzz', true, DAY, NOW)).toBe(before);
  });
});

describe('toggleInList', () => {
  it('moves the counters of the goal the task belongs to, and only of that one', () => {
    const goals = [goal('g1', { taskTotal: 2, taskDone: 1, progress: 0.5 }), goal('g2', { taskTotal: 3 })];
    const after = toggleInList(goals, 'g1', true);
    expect(after[0]).toMatchObject({ taskDone: 2, progress: 1 });
    expect(after[1]).toBe(goals[1]);
    expect(toggleInList(after, 'g1', true)[0]).toMatchObject({ taskDone: 2, progress: 1 });
    expect(toggleInList(goals, 'g2', false)[1]).toMatchObject({ taskDone: 0, progress: 0 });
  });
});

describe('toggleInToday', () => {
  const today = {
    ...sampleToday(),
    day: DAY,
    tasks: [
      {
        id: 't1',
        goalId: 'g1',
        goalTitle: 'Run',
        title: 'Late',
        dueOn: '2026-11-27',
        overdue: true,
        doneAt: null,
      },
      { id: 't2', goalId: 'g1', goalTitle: 'Run', title: 'Now', dueOn: DAY, overdue: false, doneAt: null },
    ],
  };

  it('keeps a checked task on the list, no longer overdue, and adds its XP', () => {
    const after = toggleInToday(today, 't1', true, NOW);
    expect(after.tasks).toHaveLength(2);
    expect(after.tasks[0]).toMatchObject({ doneAt: NOW, overdue: false });
    expect(after.progress.xp).toBe(today.progress.xp + XP.task);
  });

  it('unchecking restores the overdue mark and the XP', () => {
    const checked = toggleInToday(today, 't1', true, NOW);
    const after = toggleInToday(checked, 't1', false, NOW);
    expect(after.tasks[0]).toMatchObject({ doneAt: null, overdue: true });
    expect(after.progress.xp).toBe(today.progress.xp);
    expect(toggleInToday(today, 'unknown', true, NOW)).toBe(today);
  });
});

describe('progressAfterTask', () => {
  it('crosses a level when the task is what was missing, and never goes below zero', () => {
    const almost = progressFor(levelThreshold(2) - XP.task);
    expect(progressAfterTask(almost, true).level).toBe(almost.level + 1);
    expect(progressAfterTask(progressFor(5), false).xp).toBe(0);
  });
});

describe('reorderInDetail', () => {
  it('moves a task and renumbers the positions', () => {
    const before = detail([
      task('a', { position: 0 }),
      task('b', { position: 1 }),
      task('c', { position: 2 }),
    ]);
    const after = reorderInDetail(before, 'c', 0);
    expect(after.tasks.map((item) => [item.id, item.position])).toEqual([
      ['c', 0],
      ['a', 1],
      ['b', 2],
    ]);
    expect(reorderInDetail(before, 'missing', 0)).toBe(before);
  });
});
