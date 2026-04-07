"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import type { Session } from "@careprep/shared";

interface CreateSessionInput {
  patientId: string;
  chiefComplaintText: string;
  mode: "RAPID" | "FULL";
  complaintCategoryId: string;
}

/**
 * Two-step session creation:
 * 1. POST /sessions — creates session with text and mode
 * 2. POST /sessions/:id/select-complaint — sets category and generates checklist
 */
export function useCreateSession() {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: async (input: CreateSessionInput) => {
      // Step 1: Create session
      const session = await apiClient<Session>("/api/v1/sessions", {
        method: "POST",
        body: JSON.stringify({
          patientId: input.patientId,
          chiefComplaintText: input.chiefComplaintText || "General assessment",
          mode: input.mode,
          idempotencyKey: crypto.randomUUID(),
        }),
      });

      // Step 2: Select complaint category (triggers checklist generation)
      await apiClient(`/api/v1/sessions/${session.id}/select-complaint`, {
        method: "POST",
        body: JSON.stringify({
          complaintCategoryId: input.complaintCategoryId,
        }),
      });

      return { sessionId: session.id, patientId: input.patientId };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.patients.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.sessions.all });
      router.push(`/patients/${data.patientId}`);
    },
  });
}
