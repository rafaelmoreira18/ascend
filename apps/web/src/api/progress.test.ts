import { progressFor } from '@ascend/domain';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { sampleToday } from '@/features/styleguide/samples';
import { writeProgress } from './progress';
import { keys } from './queries';
import type { Me, Today } from './types';

const me = (xp: number) => ({ id: 'me', progress: progressFor(xp) }) as Me;

describe('writeProgress', () => {
  it('moves the XP in the session and in every cached day, and marks Insights stale', () => {
    const client = new QueryClient();
    const today = sampleToday();
    client.setQueryData(keys.me, me(today.progress.xp));
    client.setQueryData(keys.today(today.day), today);
    client.setQueryData(keys.today('2026-11-29'), { ...today, day: '2026-11-29' });
    client.setQueryData([...keys.insightsAll, 'overview', 30], { days: 30 });

    const next = progressFor(today.progress.xp + 30);
    const before = writeProgress(client, next);

    expect(before).toEqual(today.progress);
    expect(client.getQueryData<Me>(keys.me)?.progress).toEqual(next);
    expect(client.getQueryData<Today>(keys.today(today.day))?.progress).toEqual(next);
    expect(client.getQueryData<Today>(keys.today('2026-11-29'))?.progress).toEqual(next);
    // The rest of the day is untouched.
    expect(client.getQueryData<Today>(keys.today(today.day))?.habits).toBe(today.habits);
    expect(client.getQueryState([...keys.insightsAll, 'overview', 30])?.isInvalidated).toBe(true);
  });

  it('does nothing visible when the total did not change, and survives empty caches', () => {
    const client = new QueryClient();
    expect(writeProgress(client, progressFor(100))).toBeUndefined();
    const today = sampleToday();
    client.setQueryData(keys.me, me(today.progress.xp));
    client.setQueryData(keys.today(today.day), today);
    writeProgress(client, today.progress);
    expect(client.getQueryData<Today>(keys.today(today.day))).toBe(today);
  });
});
