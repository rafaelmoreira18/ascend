import { beforeEach, describe, expect, it } from 'vitest';
import { DRAFT_STORAGE_KEY, clearDraft, loadDraft, saveDraft } from './draft';

const DAY = '2026-11-30';

describe('morning draft', () => {
  beforeEach(() => localStorage.clear());

  it('gives back what was typed, for the same account on the same day', () => {
    saveDraft('me', DAY, { gratitudes: ['Coffee', '', ''], outcomes: null });
    expect(loadDraft('me', DAY)).toEqual({ gratitudes: ['Coffee', '', ''], outcomes: null });
    saveDraft('me', DAY, { gratitudes: ['Coffee', 'Rain', ''], outcomes: ['Ship it', '', ''] });
    expect(loadDraft('me', DAY)).toEqual({
      gratitudes: ['Coffee', 'Rain', ''],
      outcomes: ['Ship it', '', ''],
    });
  });

  it('is nobody else’s and does not survive the night', () => {
    saveDraft('me', DAY, { gratitudes: ['Coffee', '', ''], outcomes: null });
    expect(loadDraft('someone-else', DAY)).toBeNull();
    expect(loadDraft('me', '2026-12-01')).toBeNull();
  });

  it('is gone once cleared', () => {
    saveDraft('me', DAY, { gratitudes: ['Coffee', '', ''], outcomes: null });
    clearDraft();
    expect(loadDraft('me', DAY)).toBeNull();
  });

  it('ignores a stored value it cannot read, and a storage that is not there', () => {
    localStorage.setItem(DRAFT_STORAGE_KEY, '{not json');
    expect(loadDraft('me', DAY)).toBeNull();
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ userId: 'me', day: DAY, gratitudes: 'x' }));
    expect(loadDraft('me', DAY)).toBeNull();
    expect(loadDraft('me', DAY, null)).toBeNull();
    expect(() => saveDraft('me', DAY, { gratitudes: ['', '', ''], outcomes: null }, null)).not.toThrow();
  });
});
