import { describe, expect, it } from 'vitest';
import { area, assessment, goal } from './fixtures.test-support';
import type { VisionItem } from '@ascend/contracts';
import { areaColor, countByStatus, goalCovers, groupGoals } from './group';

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

describe('goalCovers', () => {
  const item = (id: string, goalId: string | null, position: number): VisionItem => ({
    id,
    caption: '',
    goalId,
    position,
    image: { id: `file-${id}`, url: `/img/${id}`, contentType: 'image/jpeg', width: 4, height: 3, sizeBytes: 1 },
    createdAt: '2026-11-01T12:00:00.000Z',
  });

  it('uses the cover a goal names, else its first image on the board, else nothing', () => {
    const board = [item('c', 'run', 2), item('a', 'run', 0), item('b', 'save', 1), item('d', null, 3)];
    const covers = goalCovers(
      [goal('run'), goal('save', { imageFileId: 'file-d' }), goal('read'), goal('gone', { imageFileId: 'x' })],
      board,
    );
    expect(covers.get('run')?.url).toBe('/img/a');
    expect(covers.get('save')?.url).toBe('/img/d');
    expect(covers.has('read')).toBe(false);
    expect(covers.has('gone')).toBe(false);
  });
});
