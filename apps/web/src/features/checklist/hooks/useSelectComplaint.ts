"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

interface SelectComplaintPayload {
  sessionId: string;
  complaintCategoryId: string;
  chiefComplaintText: string;
}

export function useSelectComplaint() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ sessionId, complaintCategoryId, chiefComplaintText }: SelectComplaintPayload) =>
      apiClient(`/api/v1/sessions/${sessionId}/select-complaint`, {
        method: "POST",
        body: JSON.stringify({ complaintCategoryId, chiefComplaintText }),
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.checklists.detail(variables.sessionId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.readiness.byChecklist(variables.sessionId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.summaries.detail(variables.sessionId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.sessions.all,
      });
    },
  });
}
