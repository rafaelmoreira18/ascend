import { AppError } from '../../common/app-error';
import { decodeCursor, encodeCursor } from './cursor';

const ID = '0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';

describe('episode cursor', () => {
  it('round-trips the sort key of a row', () => {
    const publishedAt = new Date('2026-11-23T08:00:00.000Z');
    expect(decodeCursor(encodeCursor(publishedAt, ID))).toEqual({
      publishedAt: '2026-11-23T08:00:00.000Z',
      id: ID,
    });
  });

  it('places an episode without a date at the beginning of time', () => {
    expect(decodeCursor(encodeCursor(null, ID)).publishedAt).toBe('1970-01-01T00:00:00.000Z');
  });

  it.each([
    'not-base64-json',
    '',
    Buffer.from('{"a":1}').toString('base64url'),
    Buffer.from(JSON.stringify(['yesterday', ID])).toString('base64url'),
    Buffer.from(JSON.stringify(['2026-11-23T08:00:00Z', "x'; DROP TABLE users; --"])).toString('base64url'),
    Buffer.from(JSON.stringify([42, ID])).toString('base64url'),
  ])('refuses %p as a validation error', (cursor) => {
    try {
      decodeCursor(cursor);
      throw new Error('accepted');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).fields).toEqual({ cursor: ['invalid'] });
    }
  });
});
