import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import { useAuth } from "@/providers/auth-provider";
import type { FollowUpTask, ShiftPrioritiesResult } from "@careprep/shared";

export function usePriorities(windowHours = 24) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.priorities.list(user?.fid, windowHours),
    queryFn: () => apiClient<ShiftPrioritiesResult>(`/api/v1/priorities?windowHours=${windowHours}`),
    enabled: !!user?.fid,
    staleTime: 15_000,
  });
}

export function useCompletePriorityTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string) =>
      apiClient<FollowUpTask>(`/api/v1/tasks/${taskId}/complete`, { method: "POST" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.priorities.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.patients.all });
    },
  });
}
