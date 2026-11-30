import { describe, expect, it } from 'vitest';
import { area, assessment } from '../fixtures.test-support';
import {
  NEUTRAL_SCORE,
  averageOf,
  deltaOf,
  isStale,
  lowestOf,
  radarData,
  scoreBand,
  scoresOf,
  startingScores,
  toInput,
} from './assessment';

const areas = [area('health'), area('career'), area('family')];
const labels = { current: 'Now', previous: 'Before' };

describe('startingScores', () => {
  it('starts each dial where it was left, and new areas in the middle', () => {
    const previous = assessment('2026-10-30', { health: 3, career: 8, gone: 9 });
    expect(startingScores(areas, previous)).toEqual({ health: 3, career: 8, family: NEUTRAL_SCORE });
    expect(startingScores(areas, null)).toEqual({ health: 5, career: 5, family: 5 });
  });
});

describe('toInput', () => {
  it('sends one score per active area, in wheel order, and an empty note as null', () => {
    expect(toInput(areas, { health: 2, career: 9, family: 6, gone: 1 }, '  ')).toEqual({
      scores: [
        { lifeAreaId: 'health', score: 2 },
        { lifeAreaId: 'career', score: 9 },
        { lifeAreaId: 'family', score: 6 },
      ],
      note: null,
    });
    expect(toInput(areas, {}, ' Tired month ').note).toBe('Tired month');
  });
});

describe('reading an assessment', () => {
  it('names the band of a score', () => {
    expect([0, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(scoreBand)).toEqual([
      'empty',
      'empty',
      'low',
      'low',
      'fair',
      'fair',
      'good',
      'good',
      'great',
      'great',
    ]);
  });

  it('compares with the previous assessment', () => {
    const before = scoresOf(assessment('2026-10-30', { health: 4, career: 7 }));
    const now = { health: 6, career: 5, family: 8 };
    expect(deltaOf('health', now, before)).toBe(2);
    expect(deltaOf('career', now, before)).toBe(-2);
    expect(deltaOf('family', now, before)).toBeNull();
    expect(averageOf(areas, now)).toBe(6.3);
    expect(averageOf(areas, {})).toBeNull();
  });

  it('suggests the two lowest areas, ties by wheel order', () => {
    expect(lowestOf(areas, { health: 6, career: 2, family: 2 })).toEqual(['career', 'family']);
  });

  it('asks for a new assessment after a month, or when there is none', () => {
    expect(isStale(undefined, '2026-11-30')).toBe(true);
    expect(isStale('2026-11-02', '2026-11-30')).toBe(false);
    expect(isStale('2026-10-31', '2026-11-30')).toBe(true);
  });
});

describe('radarData', () => {
  it('draws the previous wheel as a ghost behind the current one', () => {
    const data = radarData(areas, { health: 6, career: 5, family: 8 }, { health: 4 }, labels);
    expect(data.axes.map((axis) => axis.key)).toEqual(['health', 'career', 'family']);
    expect(data.series).toEqual([
      { key: 'previous', label: 'Before', values: [4, 0, 0], variant: 'ghost' },
      { key: 'current', label: 'Now', values: [6, 5, 8], variant: 'main' },
    ]);
  });

  it('has a single series without a previous assessment', () => {
    expect(radarData(areas, { health: 6 }, null, labels).series).toHaveLength(1);
    expect(radarData(areas, { health: 6 }, { gone: 3 }, labels).series).toHaveLength(1);
  });
});
