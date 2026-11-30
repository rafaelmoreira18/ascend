import type { QueryClient } from '@tanstack/react-query';
import { keys } from './queries';
import type { Me, Progress, Today } from './types';

/**
 * The account's XP and level are part of three reads: the session (`/me`), every cached day (`/today`
 * embeds them for the hero) and the Insights overview. Whatever earns or returns XP, whether a habit, a
 * task, a goal, a wheel assessment, the morning session or listening, writes the new total through here,
 * so a screen that is already open (or cached) never shows the old one.
 *
 * Returns the progress the session held before, for callers that celebrate a level crossed.
 */
export function writeProgress(client: QueryClient, progress: Progress): Progress | undefined {
  const before = client.getQueryData<Me>(keys.me)?.progress;
  client.setQueryData<Me>(keys.me, (me) => (me ? { ...me, progress } : me));
  client.setQueriesData<Today>({ queryKey: keys.todayAll }, (today) =>
    today && today.progress.xp !== progress.xp ? { ...today, progress } : today,
  );
  // Insights are derived from everything; an open one refetches, a cached one is refetched when shown.
  if (before?.xp !== progress.xp) void client.invalidateQueries({ queryKey: keys.insightsAll });
  return before;
}
