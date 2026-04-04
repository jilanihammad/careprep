import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys, staleTimes } from "@/lib/query-keys";
import type { Session } from "@careprep/shared";

export function useSession(sessionId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.checklists.detail(sessionId ?? ""),
    queryFn: () => apiClient<Session>(`/api/v1/sessions/${sessionId}`),
    enabled: !!sessionId,
    staleTime: staleTimes.checklists,
  });
}
