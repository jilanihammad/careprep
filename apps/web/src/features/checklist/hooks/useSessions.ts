"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys, staleTimes } from "@/lib/query-keys";
import type { Session } from "@careprep/shared";

/**
 * Fetch sessions for the current facility, optionally filtered by status.
 * status="active" returns IN_PROGRESS + READY sessions.
 * status="completed" returns COMPLETED sessions.
 * Omit status for all sessions.
 */
export function useSessions(options?: { status?: string }) {
  const statusParam = options?.status ? `?status=${options.status}` : "";

  return useQuery({
    queryKey: queryKeys.sessions.byStatus(options?.status ?? "all"),
    queryFn: () => apiClient<Session[]>(`/api/v1/sessions${statusParam}`),
    staleTime: staleTimes.sessions,
  });
}
