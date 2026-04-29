import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import { queryKeys } from "@/lib/query-keys";
import type { AnalyticsData, DateRange } from "../types/admin.types";
import type { UnresolvedRiskResult } from "@careprep/shared";

export function useAnalytics(dateRange: DateRange) {
  const { user } = useAuth();
  return useQuery<AnalyticsData>({
    queryKey: ["admin", "analytics", user?.fid, dateRange.from.toISOString(), dateRange.to.toISOString()],
    queryFn: () =>
      apiClient<AnalyticsData>(
        `/api/v1/facilities/${user?.fid}/analytics?from=${dateRange.from.toISOString()}&to=${dateRange.to.toISOString()}`,
      ),
    enabled: !!user?.fid,
    staleTime: 5 * 60 * 1000,
    select: (payload) => normalizeAnalytics(payload),
  });
}

export function useUnresolvedRisk(dateRange: DateRange) {
  const { user } = useAuth();
  const from = dateRange.from.toISOString();
  const to = dateRange.to.toISOString();
  return useQuery<UnresolvedRiskResult>({
    queryKey: queryKeys.admin.unresolvedRisk(user?.fid, from, to),
    queryFn: () =>
      apiClient<UnresolvedRiskResult>(
        `/api/v1/facilities/${user?.fid}/analytics/unresolved-risk?from=${from}&to=${to}&limit=5`,
      ),
    enabled: !!user?.fid,
    staleTime: 30_000,
  });
}

function normalizeAnalytics(payload: unknown): AnalyticsData {
  const maybeWrapped = payload as { data?: unknown };
  const data = (maybeWrapped.data ?? payload) as {
    callVolume?: Array<{ period?: string; date?: string; value: number }>;
    completionRate?: number | Array<{ value: number }>;
    avgPrepTimeSeconds?: Array<{ value: number }>;
    averagePrepTimeMinutes?: number;
    topComplaints?: Array<{ label: string; count: number }>;
    missingInfoBlockers?: AnalyticsData["missingInfoBlockers"];
    peakHours?: AnalyticsData["peakHours"];
  };
  const latestCompletion = Array.isArray(data.completionRate)
    ? Math.round((data.completionRate.at(-1)?.value ?? 0) * 100)
    : data.completionRate ?? 0;
  const latestPrepSeconds = data.avgPrepTimeSeconds?.at(-1)?.value ?? 0;
  return {
    callVolume:
      data.callVolume?.map((point) => ({
        date: point.date ?? point.period ?? "",
        value: point.value,
      })) ?? [],
    completionRate: latestCompletion,
    topComplaints: data.topComplaints ?? [],
    averagePrepTimeMinutes:
      data.averagePrepTimeMinutes ?? Math.round(latestPrepSeconds > 0 ? latestPrepSeconds / 60 : 0),
    missingInfoBlockers: data.missingInfoBlockers ?? [],
    peakHours: data.peakHours ?? [],
  };
}
