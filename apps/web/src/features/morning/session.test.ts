import { describe, expect, it } from 'vitest';
import { BREATH_SECONDS, breathAt, cleanEntries, prefillOutcomes, toEntries } from './session';

describe('breathAt', () => {
  it('walks the four phases of a cycle, four seconds each, counting down', () => {
    expect(breathAt(0)).toMatchObject({ phase: 'inhale', cycle: 1, secondsLeft: 4, done: false });
    expect(breathAt(999)).toMatchObject({ phase: 'inhale', secondsLeft: 4 });
    expect(breathAt(1000)).toMatchObject({ phase: 'inhale', secondsLeft: 3 });
    expect(breathAt(3999)).toMatchObject({ phase: 'inhale', secondsLeft: 1 });
    expect(breathAt(4000)).toMatchObject({ phase: 'holdIn', secondsLeft: 4 });
    expect(breathAt(8000)).toMatchObject({ phase: 'exhale', secondsLeft: 4 });
    expect(breathAt(12_500)).toMatchObject({ phase: 'holdOut', secondsLeft: 4 });
    expect(breathAt(15_999)).toMatchObject({ phase: 'holdOut', cycle: 1, secondsLeft: 1 });
    expect(breathAt(16_000)).toMatchObject({ phase: 'inhale', cycle: 2, secondsLeft: 4 });
  });

  it('lasts about two minutes and then is done', () => {
    expect(BREATH_SECONDS).toBe(128);
    expect(breathAt(64_000)).toMatchObject({ cycle: 5, progress: 0.5, done: false });
    expect(breathAt(127_999)).toMatchObject({ cycle: 8, phase: 'holdOut', done: false });
    expect(breathAt(128_000)).toMatchObject({ progress: 1, done: true });
    expect(breathAt(-50)).toMatchObject({ phase: 'inhale', cycle: 1, progress: 0 });
  });
});

describe('entries', () => {
  it('always has three slots', () => {
    expect(toEntries(undefined)).toEqual(['', '', '']);
    expect(toEntries(['a'])).toEqual(['a', '', '']);
    expect(toEntries(['a', 'b', 'c', 'd'])).toEqual(['a', 'b', 'c']);
  });

  it('sends only what was written', () => {
    expect(cleanEntries(['  Coffee ', '', '   '])).toEqual(['Coffee']);
    expect(cleanEntries(['a', 'b', 'c', 'd'])).toEqual(['a', 'b', 'c']);
    expect(cleanEntries(['x'.repeat(300)])[0]).toHaveLength(280);
  });
});

describe('prefillOutcomes', () => {
  const tasks = [
    { title: 'Book the check-up', doneAt: null },
    { title: 'Already done', doneAt: '2026-11-30T09:00:00.000Z' },
    { title: 'Long run', doneAt: null },
    { title: 'Read a chapter', doneAt: null },
    { title: 'A fourth thing', doneAt: null },
  ];

  it('offers the open tasks due today when nothing was written yet', () => {
    expect(prefillOutcomes([], tasks)).toEqual({
      outcomes: ['Book the check-up', 'Long run', 'Read a chapter'],
      fromTasks: true,
    });
  });

  it('keeps what the user already wrote', () => {
    expect(prefillOutcomes(['Ship it'], tasks)).toEqual({ outcomes: ['Ship it', '', ''], fromTasks: false });
  });

  it('starts empty without tasks', () => {
    expect(prefillOutcomes(undefined, undefined)).toEqual({ outcomes: ['', '', ''], fromTasks: false });
    expect(prefillOutcomes(['  '], [])).toEqual({ outcomes: ['', '', ''], fromTasks: false });
  });
});
