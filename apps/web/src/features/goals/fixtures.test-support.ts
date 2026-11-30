import type { Goal, GoalDetail, LifeArea, Task, WheelAssessment } from '@ascend/contracts';

/** Builders for the unit tests of this feature: valid objects with the fields a test cares about overridden. */
export function area(id: string, overrides: Partial<LifeArea> = {}): LifeArea {
  return { id, key: id, name: id, color: 'teal', icon: 'star', position: 0, archivedAt: null, ...overrides };
}

export function task(id: string, overrides: Partial<Task> = {}): Task {
  return { id, goalId: 'g1', title: id, dueOn: null, doneAt: null, doneOn: null, position: 0, ...overrides };
}

export function goal(id: string, overrides: Partial<Goal> = {}): Goal {
  return {
    id,
    title: id,
    result: 'A result',
    purpose: 'A purpose',
    targetDate: null,
    lifeAreaId: null,
    status: 'active',
    achievedAt: null,
    imageFileId: null,
    position: 0,
    createdAt: '2026-11-01T12:00:00.000Z',
    taskTotal: 0,
    taskDone: 0,
    progress: 0,
    habitCount: 0,
    habitRate: null,
    ...overrides,
  };
}

export function detail(tasks: Task[], overrides: Partial<Goal> = {}): GoalDetail {
  const done = tasks.filter((item) => item.doneAt).length;
  return {
    ...goal('g1', {
      taskTotal: tasks.length,
      taskDone: done,
      progress: tasks.length ? done / tasks.length : 0,
      ...overrides,
    }),
    tasks,
    habits: [],
  };
}

export function assessment(day: string, scores: Record<string, number>): WheelAssessment {
  return {
    id: `a-${day}`,
    day,
    note: null,
    scores: Object.entries(scores).map(([lifeAreaId, score]) => ({ lifeAreaId, score })),
    average: null,
    lowest: [],
  };
}
