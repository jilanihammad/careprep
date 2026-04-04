import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type { AnalyticsData, DateRange } from "../types/admin.types";

export function useAnalytics(dateRange: DateRange) {
  return useQuery<AnalyticsData>({
    queryKey: ["admin", "analytics", dateRange.from.toISOString(), dateRange.to.toISOString()],
    queryFn: () =>
      apiClient<AnalyticsData>(
        `/api/v1/admin/analytics?from=${dateRange.from.toISOString()}&to=${dateRange.to.toISOString()}`,
      ),
    staleTime: 5 * 60 * 1000,
  });
}
