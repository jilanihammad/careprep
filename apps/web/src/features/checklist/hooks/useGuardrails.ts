import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys, staleTimes } from "@/lib/query-keys";
import type { GuardrailState } from "@careprep/shared";

export function useGuardrails(sessionId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.readiness.byChecklist(sessionId ?? ""),
    queryFn: () => apiClient<GuardrailState>(`/api/v1/sessions/${sessionId}/readiness`),
    enabled: !!sessionId,
    staleTime: staleTimes.readiness,
  });
}
