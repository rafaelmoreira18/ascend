import { describe, expect, it } from 'vitest';
import { routerBasename } from './basename';

describe('routerBasename', () => {
  it('keeps the root as it is', () => {
    expect(routerBasename('/')).toBe('/');
  });

  it('drops the trailing slash of a sub-path', () => {
    expect(routerBasename('/ascend/')).toBe('/ascend');
    expect(routerBasename('/a/b//')).toBe('/a/b');
  });
});
