"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

interface CreatePatientInput {
  facilityId: string;
  name: string;
  mrn: string;
  dob: string;
  roomNumber?: string;
}

export function useCreatePatient() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ facilityId, ...payload }: CreatePatientInput) =>
      apiClient(`/api/v1/facilities/${facilityId}/patients`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.patients.list(variables.facilityId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.patients.all });
    },
  });
}
