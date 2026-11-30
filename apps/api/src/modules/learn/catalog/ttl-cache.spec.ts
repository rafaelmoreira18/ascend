import { TtlCache } from './ttl-cache';

describe('TtlCache', () => {
  it('returns a value until it expires', () => {
    let now = 1_000;
    const cache = new TtlCache<string>(10, () => now);
    cache.set('a', 'one', 500);
    expect(cache.get('a')).toBe('one');
    now = 1_499;
    expect(cache.get('a')).toBe('one');
    now = 1_500;
    expect(cache.get('a')).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it('drops the oldest entry when it is full, and setting a key again makes it the newest', () => {
    const cache = new TtlCache<number>(2, () => 0);
    cache.set('a', 1, 100);
    cache.set('b', 2, 100);
    cache.set('a', 3, 100);
    cache.set('c', 4, 100);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(3);
    expect(cache.get('c')).toBe(4);
  });
});
