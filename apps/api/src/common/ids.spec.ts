import { isUuid, uuidv7 } from './ids';

describe('uuidv7', () => {
  it('has the version and variant bits of RFC 9562', () => {
    for (let i = 0; i < 100; i += 1) {
      expect(uuidv7()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
  });

  it('carries the timestamp in its first 48 bits', () => {
    const now = Date.now() + 60_000;
    const id = uuidv7(now);
    expect(parseInt(id.replace(/-/g, '').slice(0, 12), 16)).toBe(now);
  });

  it('sorts by creation order, even inside one millisecond', () => {
    const now = Date.now() + 120_000;
    const ids = Array.from({ length: 5000 }, () => uuidv7(now));
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('never goes back when the clock does', () => {
    const later = uuidv7(Date.now() + 300_000);
    expect(uuidv7(Date.now()) > later).toBe(true);
  });

  it('recognises UUIDs', () => {
    expect(isUuid(uuidv7())).toBe(true);
    expect(isUuid('01890000-0000-7000-8000-00000000000')).toBe(false);
    expect(isUuid('not-a-uuid')).toBe(false);
    expect(isUuid(42)).toBe(false);
  });
});
