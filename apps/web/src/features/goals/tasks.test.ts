import { describe, expect, it } from 'vitest';
import { deadlineLabel, dueLabel, dueOf } from './tasks';

const TODAY = '2026-11-30';

describe('dueLabel', () => {
  it('says when a task is due relative to today', () => {
    expect(dueLabel({ dueOn: null, doneOn: null }, TODAY)).toBeNull();
    expect(dueLabel({ dueOn: '2026-11-27', doneOn: null }, TODAY)).toEqual({
      key: 'overdue',
      tone: 'danger',
      day: '2026-11-27',
    });
    expect(dueLabel({ dueOn: TODAY, doneOn: null }, TODAY)).toMatchObject({ key: 'today', tone: 'accent' });
    expect(dueLabel({ dueOn: '2026-12-01', doneOn: null }, TODAY)).toMatchObject({ key: 'tomorrow' });
    expect(dueLabel({ dueOn: '2026-12-09', doneOn: null }, TODAY)).toMatchObject({
      key: 'on',
      day: '2026-12-09',
    });
  });

  it('a done task says when it was done, whatever its date', () => {
    expect(dueLabel({ dueOn: '2026-11-20', doneOn: '2026-11-29' }, TODAY)).toEqual({
      key: 'done',
      tone: 'success',
      day: '2026-11-29',
    });
  });
});

describe('deadlineLabel', () => {
  it('counts days left, turning urgent in the last week', () => {
    expect(deadlineLabel(null, TODAY)).toBeNull();
    expect(deadlineLabel('2027-01-09', TODAY)).toEqual({ key: 'daysLeft', count: 40, tone: 'neutral' });
    expect(deadlineLabel('2026-12-07', TODAY)).toEqual({ key: 'daysLeft', count: 7, tone: 'xp' });
    expect(deadlineLabel(TODAY, TODAY)).toEqual({ key: 'dueToday', count: 0, tone: 'xp' });
    expect(deadlineLabel('2026-11-28', TODAY)).toEqual({ key: 'daysLate', count: 2, tone: 'danger' });
  });
});

describe('dueOf', () => {
  it('turns the choice into a date', () => {
    expect(dueOf('none', TODAY, '2026-12-25')).toBeNull();
    expect(dueOf('today', TODAY, '')).toBe(TODAY);
    expect(dueOf('tomorrow', TODAY, '')).toBe('2026-12-01');
    expect(dueOf('date', TODAY, '2026-12-25')).toBe('2026-12-25');
    expect(dueOf('date', TODAY, '')).toBeNull();
  });
});
