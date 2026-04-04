/**
 * Centralized query key factory for TanStack React Query.
 *
 * Pattern: each domain returns a hierarchy of keys so that
 * invalidation can target a single entity OR an entire list.
 *
 * Usage:
 *   queryKey: queryKeys.patients.list(facilityId)
 *   queryKey: queryKeys.patients.detail(patientId)
 *   queryClient.invalidateQueries({ queryKey: queryKeys.patients.all })
 */
export const queryKeys = {
  patients: {
    all: ["patients"] as const,
    list: (facilityId: string) => ["patients", "list", facilityId] as const,
    detail: (patientId: string) => ["patients", "detail", patientId] as const,
  },

  checklists: {
    all: ["checklists"] as const,
    list: (patientId: string) => ["checklists", "list", patientId] as const,
    detail: (checklistId: string) => ["checklists", "detail", checklistId] as const,
  },

  readiness: {
    all: ["readiness"] as const,
    byPatient: (patientId: string) => ["readiness", "patient", patientId] as const,
    byChecklist: (checklistId: string) => ["readiness", "checklist", checklistId] as const,
  },

  summaries: {
    all: ["summaries"] as const,
    detail: (summaryId: string) => ["summaries", "detail", summaryId] as const,
    byPatient: (patientId: string) => ["summaries", "patient", patientId] as const,
  },

  admin: {
    all: ["admin"] as const,
    users: () => ["admin", "users"] as const,
    facilities: () => ["admin", "facilities"] as const,
    auditLog: (page?: number) => ["admin", "audit-log", page ?? 1] as const,
  },
} as const;
