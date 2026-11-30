import { parseDuration } from './duration';

describe('parseDuration', () => {
  it.each([
    ['3723', 3723],
    ['  3723 ', 3723],
    ['3723.6', 3724],
    ['1:02:03', 3723],
    ['01:02:03', 3723],
    ['62:03', 3723],
    ['2:03', 123],
    ['0:45', 45],
    ['1:02:03.250', 3723],
    ['PT1H2M3S', 3723],
    ['PT45M', 2700],
    ['pt90s', 90],
  ])('reads %s as %d seconds', (raw, seconds) => {
    expect(parseDuration(raw)).toBe(seconds);
  });

  it('accepts a number as it is', () => {
    expect(parseDuration(1800)).toBe(1800);
  });

  it.each([
    '',
    '   ',
    'about an hour',
    '1:2:3:4',
    '-30',
    '0',
    '00:00:00',
    'PT',
    '12:345',
    '9999999',
    undefined,
    null,
    {},
  ])('treats %p as unknown', (raw) => {
    expect(parseDuration(raw)).toBeNull();
  });
});
