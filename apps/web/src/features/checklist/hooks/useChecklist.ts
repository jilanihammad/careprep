import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import type { ResponseValue } from "@careprep/shared";

interface SaveResponsesPayload {
  sessionId: string;
  responses: Record<string, ResponseValue>;
}

export function useSaveResponses() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ sessionId, responses }: SaveResponsesPayload) =>
      apiClient(`/api/v1/sessions/${sessionId}/responses`, {
        method: "POST",
        body: JSON.stringify({ version: 1, answers: responses }),
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.checklists.detail(variables.sessionId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.readiness.byChecklist(variables.sessionId),
      });
    },
  });
}
