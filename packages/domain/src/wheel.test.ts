import { describe, expect, it } from 'vitest';
import { areaKeyFor, checkAssessment, isWheelScore, lowestAreas, wheelAverage } from './wheel.js';

const scores = (values: Record<string, number>) =>
  Object.entries(values).map(([lifeAreaId, score]) => ({ lifeAreaId, score }));

describe('lowestAreas', () => {
  const order = ['health', 'career', 'family', 'leisure'];

  it('returns the two lowest areas, lowest first', () => {
    expect(lowestAreas(scores({ health: 7, career: 3, family: 9, leisure: 4 }), order)).toEqual([
      'career',
      'leisure',
    ]);
  });

  it('breaks ties by the order of the wheel', () => {
    expect(lowestAreas(scores({ leisure: 5, family: 5, career: 5, health: 5 }), order)).toEqual([
      'health',
      'career',
    ]);
  });

  it('ignores areas that are no longer in the wheel and honours the count', () => {
    const all = scores({ gone: 0, health: 6, career: 2, family: 8, leisure: 1 });
    expect(lowestAreas(all, order)).toEqual(['leisure', 'career']);
    expect(lowestAreas(all, order, 1)).toEqual(['leisure']);
    expect(lowestAreas([], order)).toEqual([]);
  });
});

describe('wheelAverage', () => {
  it('is the mean with one decimal', () => {
    expect(wheelAverage(scores({ a: 7, b: 4, c: 6 }))).toBe(5.7);
    expect(wheelAverage([])).toBeNull();
  });
});

describe('checkAssessment', () => {
  const active = ['a', 'b', 'c'];

  it('accepts one valid score per active area', () => {
    expect(checkAssessment(scores({ a: 0, b: 10, c: 5 }), active)).toBeNull();
  });

  it('names the rule that is broken', () => {
    expect(checkAssessment(scores({ a: 1, b: 2 }), active)).toBe('incomplete');
    expect(checkAssessment(scores({ a: 1, b: 2, c: 3, d: 4 }), active)).toBe('unknownArea');
    expect(checkAssessment(scores({ a: 1, b: 2, c: 11 }), active)).toBe('scoreOutOfRange');
    expect(checkAssessment(scores({ a: 1, b: 2, c: 2.5 }), active)).toBe('scoreOutOfRange');
    expect(
      checkAssessment(
        [
          { lifeAreaId: 'a', score: 1 },
          { lifeAreaId: 'a', score: 2 },
          { lifeAreaId: 'b', score: 2 },
        ],
        active,
      ),
    ).toBe('duplicateArea');
  });

  it('knows a score', () => {
    expect(isWheelScore(0)).toBe(true);
    expect(isWheelScore(10)).toBe(true);
    expect(isWheelScore(-1)).toBe(false);
    expect(isWheelScore('5')).toBe(false);
  });
});

describe('areaKeyFor', () => {
  it('makes a slug and numbers it when taken', () => {
    expect(areaKeyFor('Saúde & Corpo', new Set())).toBe('saude-corpo');
    expect(areaKeyFor('Travel', new Set(['travel']))).toBe('travel-2');
    expect(areaKeyFor('Travel', new Set(['travel', 'travel-2']))).toBe('travel-3');
    expect(areaKeyFor('旅行', new Set())).toBe('area');
  });
});
