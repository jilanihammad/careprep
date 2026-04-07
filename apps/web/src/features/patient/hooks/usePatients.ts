"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys, staleTimes } from "@/lib/query-keys";
import type { PatientListItem } from "@careprep/shared";

interface PatientsResponse {
  patients: PatientListItem[];
  nextCursor: string | null;
  total: number;
}

export function usePatients(facilityId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.patients.list(facilityId ?? ""),
    queryFn: () => apiClient<PatientsResponse>(`/api/v1/facilities/${facilityId}/patients`),
    enabled: !!facilityId,
    staleTime: staleTimes.patients,
    select: (data) => data.patients,
  });
}
