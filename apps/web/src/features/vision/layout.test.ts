import { describe, expect, it } from 'vitest';
import { distribute, fitWithin, move } from './layout';

describe('fitWithin', () => {
  it('scales the longest side down to the limit and keeps the proportions', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(5000, 10, 1600)).toEqual({ width: 1600, height: 3 });
  });

  it('never enlarges', () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(1600, 1600, 1600)).toEqual({ width: 1600, height: 1600 });
    expect(fitWithin(0, 0, 1600)).toEqual({ width: 0, height: 0 });
  });
});

describe('distribute', () => {
  const item = (id: string, width: number, height: number) => ({ id, image: { width, height } });
  const ids = (columns: Array<Array<{ id: string }>>) =>
    columns.map((column) => column.map((entry) => entry.id));

  it('fills the shortest column first, left to right on a tie', () => {
    const items = [item('a', 3, 4), item('b', 4, 3), item('c', 1, 1), item('d', 3, 4), item('e', 4, 3)];
    // a (1.33) | b (0.75) -> c under b (1.75) -> d under a (2.67) -> e under b (2.5)
    expect(ids(distribute(items, 2))).toEqual([
      ['a', 'd'],
      ['b', 'c', 'e'],
    ]);
  });

  it('keeps every item exactly once and tolerates images without a size', () => {
    const items = [item('a', 0, 0), item('b', 0, 0), item('c', 2, 1)];
    const columns = distribute(items, 2);
    expect(
      columns
        .flat()
        .map((entry) => entry.id)
        .sort(),
    ).toEqual(['a', 'b', 'c']);
    expect(ids(columns)).toEqual([['a', 'c'], ['b']]);
    expect(distribute([], 2)).toEqual([[], []]);
  });
});

describe('move', () => {
  it('moves an element and leaves the original list alone', () => {
    const list = ['a', 'b', 'c', 'd'];
    expect(move(list, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(move(list, 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(list).toEqual(['a', 'b', 'c', 'd']);
  });

  it('ignores moves that go nowhere', () => {
    const list = ['a', 'b'];
    expect(move(list, 0, 0)).toEqual(list);
    expect(move(list, 0, 2)).toEqual(list);
    expect(move(list, -1, 1)).toEqual(list);
  });
});
