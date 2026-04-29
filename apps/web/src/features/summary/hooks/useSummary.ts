import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys, staleTimes } from "@/lib/query-keys";
import type { SummaryOutput } from "@careprep/shared";

export function useSummary(sessionId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.summaries.detail(sessionId ?? ""),
    queryFn: () => apiClient<SummaryOutput>(`/api/v1/sessions/${sessionId}/summary`),
    enabled: !!sessionId,
    staleTime: staleTimes.summaries,
  });
}

export function useGenerateSummary() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      sessionId,
      nurseRecommendation,
    }: {
      sessionId: string;
      nurseRecommendation?: string;
    }) =>
      apiClient(`/api/v1/sessions/${sessionId}/generate-summary`, {
        method: "POST",
        body: JSON.stringify({ nurseRecommendation }),
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.summaries.detail(variables.sessionId),
      });
    },
  });
}

export function useUpdateNurseRecommendation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      sessionId,
      nurseRecommendation,
    }: {
      sessionId: string;
      nurseRecommendation: string;
    }) =>
      apiClient(`/api/v1/sessions/${sessionId}/summary/recommendation`, {
        method: "PUT",
        body: JSON.stringify({ nurseRecommendation }),
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.summaries.detail(variables.sessionId),
      });
    },
  });
}

export function useUpdateProviderResponse() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      sessionId,
      providerResponse,
    }: {
      sessionId: string;
      providerResponse: string;
    }) =>
      apiClient(`/api/v1/sessions/${sessionId}/summary/provider-response`, {
        method: "PUT",
        body: JSON.stringify({ providerResponse }),
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.summaries.detail(variables.sessionId),
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
    },
  });
}
