import type { SessionMode, SessionPriority, SessionStatus } from "@careprep/db";

/** Core session output returned by queries. */
export interface SessionOutput {
  id: string;
  userId: string;
  patientId: string;
  facilityId: string;
  complaintCategoryId: string;
  chiefComplaintText: string;
  mode: SessionMode;
  priority: SessionPriority;
  status: SessionStatus;
  checklist: ChecklistData | null;
  responses: ResponsesData | null;
  readiness: unknown | null;
  summaryText: string | null;
  handoffText: string | null;
  isEmergency: boolean;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
}

/** JSONB checklist stored on the session. */
export interface ChecklistData {
  schema_version: number;
  sections: ChecklistSection[];
  generatedAt: string;
  source: "llm" | "deterministic" | "merged";
}

export interface ChecklistSection {
  id: string;
  title: string;
  questions: ChecklistQuestion[];
}

export interface ChecklistQuestion {
  id: string;
  text: string;
  type: string;
  required: boolean;
  source: "required" | "llm" | "auto_populated" | "emergency";
  options?: string[];
  autoPopulatedValue?: unknown;
  autoPopulatedAt?: string;
}

/** JSONB responses stored on the session. */
export interface ResponsesData {
  schema_version: number;
  answers: Record<string, ResponseAnswer>;
}

export interface ResponseAnswer {
  value: unknown;
  answeredAt: string;
  skipped?: boolean;
}
