import type {
  Goal,
  GoalDetail,
  GoalInput,
  GoalPatch,
  GoalResult,
  LifeArea,
  LifeAreaInput,
  LifeAreaPatch,
  Task,
  TaskInput,
  TaskPatch,
  WheelAssessment,
  WheelAssessmentInput,
  WheelAssessmentResult,
} from '@ascend/contracts';
import { levelTitleKey } from '@ascend/domain';
import { queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { isApiError, request } from '@/api/client';
import { writeProgress } from '@/api/progress';
import { keys } from '@/api/queries';
import type { Me, Progress } from '@/api/types';
import { errorMessage } from '@/lib/errors';
import { useUi } from '@/stores/ui';
import { toast } from '@/ui';

export const goalKeys = {
  all: ['goals'] as const,
  list: ['goals', 'list'] as const,
  detail: (id: string) => ['goals', 'detail', id] as const,
  areas: ['life-areas'] as const,
  assessments: ['wheel-assessments'] as const,
};

/** Active and archived areas in one request (active first, in wheel order); screens split them. */
export const lifeAreasQuery = queryOptions({
  queryKey: goalKeys.areas,
  queryFn: ({ signal }) => request<LifeArea[]>('/life-areas', { query: { includeArchived: true }, signal }),
  staleTime: 60_000,
});

export const assessmentsQuery = queryOptions({
  queryKey: goalKeys.assessments,
  queryFn: ({ signal }) => request<WheelAssessment[]>('/wheel-assessments', { signal }),
  staleTime: 60_000,
});

export const goalsQuery = queryOptions({
  queryKey: goalKeys.list,
  queryFn: ({ signal }) => request<Goal[]>('/goals', { signal }),
});

export const goalQuery = (id: string) =>
  queryOptions({
    queryKey: goalKeys.detail(id),
    queryFn: ({ signal }) => request<GoalDetail>(`/goals/${id}`, { signal }),
  });

export const useLifeAreas = () => useQuery(lifeAreasQuery);
export const useAssessments = () => useQuery(assessmentsQuery);
export const useGoals = () => useQuery(goalsQuery);
export const useGoal = (id: string) => useQuery(goalQuery(id));

/** Codes of this feature are translated here; everything else falls back to the shared messages. */
export function goalsError(t: TFunction, error: unknown): string {
  const code = isApiError(error) ? error.code : 'unknown';
  return t(`goals:errors.${code}`, { defaultValue: errorMessage(t, error) });
}

/** Writes the account's new XP wherever it is shown and plays the level-up moment when a level was crossed. */
export function applyProgress(client: QueryClient, progress: Progress): void {
  const before = writeProgress(client, progress);
  if (before && progress.level > before.level) {
    useUi.getState().celebrate({ level: progress.level, titleKey: levelTitleKey(progress.level) });
  }
}

function useReportError() {
  const { t } = useTranslation();
  return (error: unknown) => {
    toast(goalsError(t, error), { tone: 'danger' });
  };
}

/** Goals feed Today (tasks) and the habit form (goal picker): both follow any change here. */
function invalidateGoals(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: goalKeys.all });
  void client.invalidateQueries({ queryKey: keys.todayAll });
}

export function useSaveAssessment() {
  const client = useQueryClient();
  const onError = useReportError();
  return useMutation({
    mutationFn: ({ day, input }: { day: string; input: WheelAssessmentInput }) =>
      request<WheelAssessmentResult>(`/wheel-assessments/${day}`, { method: 'PUT', body: input }),
    onSuccess: (result) => {
      applyProgress(client, result.progress);
      // The first assessment is what ends onboarding.
      client.setQueryData<Me>(keys.me, (me) => (me ? { ...me, onboarded: true } : me));
      void client.invalidateQueries({ queryKey: goalKeys.assessments });
    },
    onError,
  });
}

export function useCreateGoal() {
  const client = useQueryClient();
  const onError = useReportError();
  return useMutation({
    mutationFn: (input: GoalInput) => request<GoalDetail>('/goals', { method: 'POST', body: input }),
    onSuccess: (goal) => {
      client.setQueryData(goalKeys.detail(goal.id), goal);
      invalidateGoals(client);
    },
    onError,
  });
}

export function useUpdateGoal() {
  const client = useQueryClient();
  const onError = useReportError();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: GoalPatch }) =>
      request<GoalDetail>(`/goals/${id}`, { method: 'PATCH', body: patch }),
    onSuccess: (goal) => {
      client.setQueryData(goalKeys.detail(goal.id), goal);
      invalidateGoals(client);
    },
    onError,
  });
}

export type GoalAction = 'achieve' | 'archive' | 'reopen';

export function useGoalTransition() {
  const client = useQueryClient();
  const onError = useReportError();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: GoalAction }) =>
      request<GoalResult>(`/goals/${id}/${action}`, { method: 'POST' }),
    onSuccess: (result) => {
      applyProgress(client, result.account);
      invalidateGoals(client);
    },
    onError,
  });
}

export function useCreateTask() {
  const client = useQueryClient();
  const onError = useReportError();
  return useMutation({
    mutationFn: ({ goalId, input }: { goalId: string; input: TaskInput }) =>
      request<Task>(`/goals/${goalId}/tasks`, { method: 'POST', body: input }),
    onSuccess: () => invalidateGoals(client),
    onError,
  });
}

export function useUpdateTask() {
  const client = useQueryClient();
  const onError = useReportError();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TaskPatch }) =>
      request<Task>(`/tasks/${id}`, { method: 'PATCH', body: patch }),
    onSettled: () => invalidateGoals(client),
    onError,
  });
}

export function useDeleteTask() {
  const client = useQueryClient();
  const onError = useReportError();
  return useMutation({
    mutationFn: (id: string) => request<void>(`/tasks/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateGoals(client),
    onError,
  });
}

function useAreaMutation<TInput>(send: (input: TInput) => Promise<LifeArea>) {
  const client = useQueryClient();
  const onError = useReportError();
  return useMutation({
    mutationFn: send,
    onSettled: () => {
      void client.invalidateQueries({ queryKey: goalKeys.areas });
      // `lowest` only names active areas, so archiving one changes the suggestions.
      void client.invalidateQueries({ queryKey: goalKeys.assessments });
    },
    onError,
  });
}

export const useCreateArea = () =>
  useAreaMutation((input: LifeAreaInput) =>
    request<LifeArea>('/life-areas', { method: 'POST', body: input }),
  );

export const useUpdateArea = () =>
  useAreaMutation(({ id, patch }: { id: string; patch: LifeAreaPatch }) =>
    request<LifeArea>(`/life-areas/${id}`, { method: 'PATCH', body: patch }),
  );

export const useArchiveArea = () =>
  useAreaMutation(({ id, archived }: { id: string; archived: boolean }) =>
    request<LifeArea>(`/life-areas/${id}/${archived ? 'archive' : 'restore'}`, { method: 'POST' }),
  );
