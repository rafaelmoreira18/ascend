import type {
  InsightsGoal,
  InsightsHabit,
  InsightsHeatmap,
  InsightsOverview,
  InsightsWheel,
} from '@ascend/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { request } from '@/api/client';
import { keys } from '@/api/queries';

/** The periods the API accepts, in days ending today. */
export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];

export const insightKeys = {
  all: keys.insightsAll,
  overview: (days: Period) => ['insights', 'overview', days] as const,
  heatmap: (year: number | null) => ['insights', 'heatmap', year] as const,
  wheel: (days: Period) => ['insights', 'wheel', days] as const,
  goals: ['insights', 'goals'] as const,
  habit: (id: string, days: Period) => ['insights', 'habit', id, days] as const,
};

/**
 * Insights are derived from everything else, so they are never trusted for long: each query is stale at
 * once and refetches when the tab is opened, while the last answer stays on screen in the meantime.
 */
const fresh = { staleTime: 0 } as const;

export const overviewQuery = (days: Period) =>
  queryOptions({
    queryKey: insightKeys.overview(days),
    queryFn: ({ signal }) => request<InsightsOverview>('/insights/overview', { query: { days }, signal }),
    ...fresh,
  });

export const heatmapQuery = (year: number | null) =>
  queryOptions({
    queryKey: insightKeys.heatmap(year),
    queryFn: ({ signal }) =>
      request<InsightsHeatmap>('/insights/heatmap', { query: { year: year ?? undefined }, signal }),
    ...fresh,
  });

export const wheelQuery = (days: Period) =>
  queryOptions({
    queryKey: insightKeys.wheel(days),
    queryFn: ({ signal }) => request<InsightsWheel>('/insights/wheel', { query: { days }, signal }),
    ...fresh,
  });

export const goalsPaceQuery = queryOptions({
  queryKey: insightKeys.goals,
  queryFn: ({ signal }) => request<InsightsGoal[]>('/insights/goals', { signal }),
  ...fresh,
});

export const habitInsightsQuery = (id: string, days: Period) =>
  queryOptions({
    queryKey: insightKeys.habit(id, days),
    queryFn: ({ signal }) => request<InsightsHabit>(`/insights/habits/${id}`, { query: { days }, signal }),
    ...fresh,
  });

// Switching the period keeps the previous numbers on screen until the new ones arrive: no skeleton flash.
export const useOverview = (days: Period) =>
  useQuery({ ...overviewQuery(days), placeholderData: keepPreviousData });
export const useHeatmap = (year: number | null) =>
  useQuery({ ...heatmapQuery(year), placeholderData: keepPreviousData });
export const useWheel = (days: Period) =>
  useQuery({ ...wheelQuery(days), placeholderData: keepPreviousData });
export const useGoalsPace = () => useQuery(goalsPaceQuery);
export const useHabitInsights = (id: string | null, days: Period) =>
  useQuery({ ...habitInsightsQuery(id ?? '', days), enabled: id !== null });
