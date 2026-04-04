/** Session and checklist types shared between API and web. */

export type AnswerType = "text" | "number" | "boolean" | "select" | "multi-select";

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

export type SessionStatus = "active" | "completed" | "expired";

export interface Session {
  id: string;
  patientId: string;
  facilityId: string;
  complaint: string;
  status: SessionStatus;
  mode: "RAPID" | "FULL";
  checklist: ChecklistItem | null;
  responses: SessionResponses | null;
  createdAt: string;
  updatedAt: string;
}
