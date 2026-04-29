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

  sessions: {
    all: ["sessions"] as const,
    detail: (sessionId: string) => ["sessions", "detail", sessionId] as const,
    byPatient: (patientId: string) => ["sessions", "patient", patientId] as const,
    byStatus: (status: string) => ["sessions", "byStatus", status] as const,
  },

  tasks: {
    all: ["tasks"] as const,
    list: (filters: Record<string, unknown>) => ["tasks", "list", filters] as const,
    suggestions: (sessionId: string) => ["tasks", "suggestions", sessionId] as const,
  },

  priorities: {
    all: ["priorities"] as const,
    list: (facilityId: string | undefined, windowHours?: number) =>
      ["priorities", "list", facilityId ?? "unknown", windowHours ?? 24] as const,
  },

  admin: {
    all: ["admin"] as const,
    users: () => ["admin", "users"] as const,
    facilities: () => ["admin", "facilities"] as const,
    auditLog: (page?: number) => ["admin", "audit-log", page ?? 1] as const,
    unresolvedRisk: (facilityId: string | undefined, from: string, to: string) =>
      ["admin", "unresolved-risk", facilityId ?? "unknown", from, to] as const,
  },
} as const;

/** Per-resource stale times (in ms) for use with TanStack Query's `staleTime` option. */
export const staleTimes = {
  /** Patients are relatively stable — 2 minutes. */
  patients: 2 * 60 * 1_000,
  /** Checklists are actively edited — 30 seconds. */
  checklists: 30 * 1_000,
  /** Readiness scores update in near-real-time — 15 seconds. */
  readiness: 15 * 1_000,
  /** Summaries are generated and rarely change — 5 minutes. */
  summaries: 5 * 60 * 1_000,
  /** Sessions are actively being worked — 30 seconds. */
  sessions: 30 * 1_000,
  /** Admin data is infrequently updated — 5 minutes. */
  admin: 5 * 60 * 1_000,
} as const;
