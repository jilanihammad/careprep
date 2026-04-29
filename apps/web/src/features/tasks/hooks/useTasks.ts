import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import type { FollowUpTask, FollowUpTaskPriority, FollowUpTaskSource, FollowUpTaskSuggestion } from "@careprep/shared";

export function useTasks(filters: { status?: string; patientId?: string; sessionId?: string } = {}) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.patientId) params.set("patientId", filters.patientId);
  if (filters.sessionId) params.set("sessionId", filters.sessionId);

  return useQuery({
    queryKey: queryKeys.tasks.list(filters),
    queryFn: () => apiClient<{ tasks: FollowUpTask[] }>(`/api/v1/tasks?${params.toString()}`),
    staleTime: 30_000,
  });
}

export function useTaskSuggestions(sessionId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.tasks.suggestions(sessionId ?? ""),
    queryFn: () =>
      apiClient<{ suggestions: FollowUpTaskSuggestion[] }>(
        `/api/v1/sessions/${sessionId}/task-suggestions`,
      ),
    enabled: !!sessionId,
    staleTime: 30_000,
  });
}

export function useCreateTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      patientId: string;
      sessionId?: string | null;
      title: string;
      description?: string | null;
      dueAt?: string | null;
      priority: FollowUpTaskPriority;
      source: FollowUpTaskSource;
      sourceDetail?: string | null;
    }) =>
      apiClient<FollowUpTask>("/api/v1/tasks", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.priorities.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.patients.all });
    },
  });
}

export function useCompleteTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string) =>
      apiClient<FollowUpTask>(`/api/v1/tasks/${taskId}/complete`, { method: "POST" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.priorities.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.patients.all });
    },
  });
}
