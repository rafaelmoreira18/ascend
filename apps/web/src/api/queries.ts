import { queryOptions } from '@tanstack/react-query';
import { request } from './client';
import type { Habit, HabitTemplate, Me, Today } from './types';

/** Query keys and fetchers every feature shares. Features build their hooks on these and add their own next to their screens. */
export const keys = {
  me: ['me'] as const,
  today: (day: string) => ['today', day] as const,
  todayAll: ['today'] as const,
  habits: (includeArchived: boolean) => ['habits', { includeArchived }] as const,
  habitsAll: ['habits'] as const,
  habitTemplates: ['habit-templates'] as const,
  /** Every Insights read (`features/insights/api.ts` builds its keys under it). */
  insightsAll: ['insights'] as const,
};

export const meQuery = queryOptions({
  queryKey: keys.me,
  queryFn: ({ signal }) => request<Me>('/me', { signal }),
  staleTime: 5 * 60_000,
  retry: false,
});

export const todayQuery = (day: string) =>
  queryOptions({
    queryKey: keys.today(day),
    queryFn: ({ signal }) => request<Today>('/today', { query: { day }, signal }),
  });

export const habitsQuery = (includeArchived: boolean) =>
  queryOptions({
    queryKey: keys.habits(includeArchived),
    queryFn: ({ signal }) =>
      request<Habit[]>('/habits', { query: { includeArchived: includeArchived || undefined }, signal }),
  });

export const habitTemplatesQuery = queryOptions({
  queryKey: keys.habitTemplates,
  queryFn: ({ signal }) => request<HabitTemplate[]>('/habit-templates', { signal }),
  // The catalog only changes with a release.
  staleTime: 24 * 60 * 60_000,
});
