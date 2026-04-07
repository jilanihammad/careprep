/** Session and checklist types shared between API and web. */

export type AnswerType = "text" | "number" | "boolean" | "select" | "multi-select";

/** Maps backend question types (Prisma AnswerType) to frontend display types. */
const QUESTION_TYPE_MAP: Record<string, AnswerType> = {
  FREE_TEXT: "text",
  NUMERIC: "number",
  YES_NO: "boolean",
  MULTI_SELECT: "multi-select",
  TIMESTAMP: "text",
};

/** Convert a backend answer type to its frontend display type. */
export function mapQuestionType(backendType: string): AnswerType {
  return QUESTION_TYPE_MAP[backendType] ?? "text";
}

export interface ChecklistQuestion {
  id: string;
  text: string;
  type: AnswerType;
  required: boolean;
  options?: string[];
  ehrValue?: string;
  answer?: unknown;
}

export interface ChecklistSection {
  id: string;
  title: string;
  questions: ChecklistQuestion[];
}

export interface ChecklistItem {
  version: number;
  sections: ChecklistSection[];
}

export interface ResponseValue {
  value: unknown;
  answeredAt: string;
  skipped?: boolean;
  source?: "nurse" | "ehr";
}

export interface SessionResponses {
  version: number;
  answers: Record<string, ResponseValue>;
}

export type ReadinessSeverity = "low" | "medium" | "high" | "critical";

export interface ReadinessFlag {
  type: string;
  message: string;
  severity: ReadinessSeverity;
}

export interface ReadinessState {
  ready: boolean;
  score: number;
  maxScore: number;
  missingRequired: string[];
  flags: ReadinessFlag[];
}

/** Canonical session statuses — matches Prisma SessionStatus enum. */
export type SessionStatus = "IN_PROGRESS" | "READY" | "COMPLETED" | "ABANDONED";

/**
 * Status aliases accepted as query parameters.
 * "active" maps to IN_PROGRESS + READY at query time.
 */
export type SessionStatusAlias = "active";

/** Map query alias to canonical statuses. */
export function resolveStatusAlias(alias: string): SessionStatus[] {
  if (alias === "active") return ["IN_PROGRESS", "READY"];
  if (alias === "completed") return ["COMPLETED"];
  return [alias as SessionStatus];
}

export interface Session {
  id: string;
  patientId: string;
  facilityId: string;
  userId: string;
  complaintCategoryId: string;
  chiefComplaintText: string;
  status: SessionStatus;
  mode: "RAPID" | "FULL";
  priority: "ROUTINE" | "URGENT" | "STAT";
  checklist: ChecklistItem | null;
  responses: SessionResponses | null;
  readiness: ReadinessState | null;
  summaryText: string | null;
  handoffText: string | null;
  isEmergency?: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  /** Enriched patient info for display — populated by list/detail endpoints. */
  patientName?: string;
  patientRoom?: string;
  patientMrn?: string;
}
