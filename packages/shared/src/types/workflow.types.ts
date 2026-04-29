export type FollowUpTaskStatus = "OPEN" | "COMPLETED" | "CANCELED";
export type FollowUpTaskSource =
  | "MANUAL"
  | "MISSING_DATA_SUGGESTION"
  | "PROVIDER_RESPONSE_SUGGESTION"
  | "RECOMMENDATION_SUGGESTION"
  | "AI_SUGGESTION";
export type FollowUpTaskPriority = "ROUTINE" | "URGENT";

export interface FollowUpTask {
  id: string;
  facilityId: string;
  patientId: string;
  patientName?: string | null;
  patientRoom?: string | null;
  sessionId: string | null;
  title: string;
  description: string | null;
  dueAt: string | null;
  priority: FollowUpTaskPriority;
  status: FollowUpTaskStatus;
  source: FollowUpTaskSource;
  sourceDetail: string | null;
  createdByUserId: string;
  completedByUserId: string | null;
  canceledByUserId: string | null;
  completedAt: string | null;
  canceledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FollowUpTaskSuggestion {
  id: string;
  title: string;
  description: string | null;
  dueAt: string | null;
  priority: FollowUpTaskPriority;
  source: Exclude<FollowUpTaskSource, "MANUAL">;
  rationale: string;
}

export type ShiftPriorityKind =
  | "overdue_task"
  | "open_task"
  | "stat_session"
  | "urgent_session"
  | "blocked_readiness"
  | "aging_active_prep"
  | "high_risk_recent";

export type ShiftPrioritySeverity = "stat" | "urgent" | "attention" | "routine";

export interface ShiftPriorityItem {
  id: string;
  kind: ShiftPriorityKind;
  rank: number;
  score: number;
  severity: ShiftPrioritySeverity;
  reasons: string[];
  patient: {
    id: string;
    name: string;
    room: string | null;
  };
  session?: {
    id: string;
    status: string;
  } | null;
  task?: {
    id: string;
    status: FollowUpTaskStatus;
  } | null;
  primaryAction: {
    label: string;
    href: string;
  };
  secondaryActions: Array<{
    label: string;
    href: string;
  }>;
  createdAt: string;
  dueAt: string | null;
  source: string;
}

export interface ShiftPrioritiesResult {
  asOf: string;
  windowHours: number;
  items: ShiftPriorityItem[];
  counts: {
    overdueTasks: number;
    urgentSessions: number;
    blockedPrep: number;
  };
}

export interface UnresolvedRiskDrilldownItem {
  id: string;
  kind:
    | "blocked_session"
    | "overdue_task"
    | "missing_provider_response"
    | "urgent_session"
    | "repeat_condition_change"
    | "high_priority_work";
  patient: {
    id: string;
    name: string;
    room: string | null;
  };
  sessionId: string | null;
  taskId: string | null;
  reason: string;
  status: string;
  severity: ShiftPrioritySeverity;
  dueAt: string | null;
  updatedAt: string;
  ageLabel: string;
  action: {
    label: string;
    href: string;
  };
}

export interface UnresolvedRiskResult {
  facilityId: string;
  asOf: string;
  window: {
    from: string;
    to: string;
  };
  partialData: Array<"tasks" | "provider_response" | "priorities">;
  counts: {
    blockedSessions: number;
    overdueTasks: number;
    missingProviderResponses: number;
    urgentSessions: number;
    repeatConditionChanges: number;
    highPriorityWork: number;
  };
  drilldowns: {
    blockedSessions: UnresolvedRiskDrilldownItem[];
    overdueTasks: UnresolvedRiskDrilldownItem[];
    missingProviderResponses: UnresolvedRiskDrilldownItem[];
    urgentSessions: UnresolvedRiskDrilldownItem[];
    repeatConditionChanges: UnresolvedRiskDrilldownItem[];
    highPriorityWork: UnresolvedRiskDrilldownItem[];
  };
}
