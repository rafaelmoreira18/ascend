import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { request } from '@/api/client';
import { habitTemplatesQuery, habitsQuery, keys } from '@/api/queries';
import type { Habit, HabitInput } from '@/api/types';
import { errorMessage } from '@/lib/errors';
import { toast } from '@/ui';

/** Active and archived habits in one request; the screen splits them. */
export function useHabits() {
  return useQuery(habitsQuery(true));
}

export function useHabitTemplates(enabled: boolean) {
  return useQuery({ ...habitTemplatesQuery, enabled });
}

function useHabitMutation<TInput>(send: (input: TInput) => Promise<Habit>, successKey: string) {
  const client = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: send,
    onSuccess: () => {
      // Today is a read model over habits: it changes whenever they do.
      void client.invalidateQueries({ queryKey: keys.habitsAll });
      void client.invalidateQueries({ queryKey: keys.todayAll });
      toast(t(successKey), { tone: 'success' });
    },
    onError: (error) => toast(errorMessage(t, error), { tone: 'danger' }),
  });
}

export function useCreateHabit() {
  return useHabitMutation(
    (input: HabitInput) => request<Habit>('/habits', { method: 'POST', body: input }),
    'habits:toasts.created',
  );
}

export function useUpdateHabit() {
  return useHabitMutation(
    ({ id, input }: { id: string; input: Partial<HabitInput> }) =>
      request<Habit>(`/habits/${id}`, { method: 'PATCH', body: input }),
    'habits:toasts.saved',
  );
}

export function useArchiveHabit() {
  return useHabitMutation(
    (id: string) => request<Habit>(`/habits/${id}/archive`, { method: 'POST' }),
    'habits:toasts.archived',
  );
}

export function useRestoreHabit() {
  return useHabitMutation(
    (id: string) => request<Habit>(`/habits/${id}/restore`, { method: 'POST' }),
    'habits:toasts.restored',
  );
}
