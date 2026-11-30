import { describe, expect, it } from 'vitest';
import { area, assessment, goal } from './fixtures.test-support';
import { areaColor, countByStatus, groupGoals } from './group';

describe('groupGoals', () => {
  const areas = [
    area('health'),
    area('career'),
    area('family'),
    area('old', { archivedAt: '2026-10-01T00:00:00Z' }),
  ];

  it('groups by area in wheel order, skips empty areas and puts loose goals last', () => {
    const goals = [
      goal('loose'),
      goal('promotion', { lifeAreaId: 'career' }),
      goal('run', { lifeAreaId: 'health' }),
      goal('swim', { lifeAreaId: 'health' }),
      goal('legacy', { lifeAreaId: 'old' }),
      goal('orphan', { lifeAreaId: 'deleted-area' }),
    ];
    const sections = groupGoals(goals, areas, assessment('2026-11-28', { health: 4, career: 7 }));
    expect(
      sections.map((section) => [section.area?.id ?? null, section.goals.map((item) => item.id)]),
    ).toEqual([
      ['health', ['run', 'swim']],
      ['career', ['promotion']],
      ['old', ['legacy']],
      [null, ['loose', 'orphan']],
    ]);
    expect(sections.map((section) => section.score)).toEqual([4, 7, null, null]);
  });

  it('is empty without goals', () => {
    expect(groupGoals([], areas)).toEqual([]);
  });
});

describe('countByStatus', () => {
  it('counts each status', () => {
    const goals = [
      goal('a'),
      goal('b', { status: 'achieved' }),
      goal('c'),
      goal('d', { status: 'archived' }),
    ];
    expect(countByStatus(goals)).toEqual({ active: 2, achieved: 1, archived: 1 });
  });
});

describe('areaColor', () => {
  it('points at the token of the hue, or at the accent without one', () => {
    expect(areaColor('rose')).toBe('var(--area-rose)');
    expect(areaColor(null)).toBe('var(--accent)');
  });
});
