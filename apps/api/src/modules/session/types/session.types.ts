import type { SessionMode, SessionPriority, SessionStatus } from "@careprep/db";
import type {
  AiArtifactType,
  AiFallbackReason,
  AiOutcome,
  AiProviderState,
} from "@careprep/shared";

export type ChecklistQuestionSource =
  | "required"
  | "emergency"
  | "optional_bank"
  | "ai_suggested"
  | "auto_populated";

export interface ChecklistQuestionProvenance {
  kind: ChecklistQuestionSource;
  provider?: string;
  generatedAt?: string;
  suggestionReason?: string;
}

export interface ChecklistRuntimeMetadata {
  artifactType: AiArtifactType;
  aiSuggestionsPresent: boolean;
  aiSuggestionCount: number;
  outcome: AiOutcome;
  fallbackUsed: boolean;
  fallbackReason: AiFallbackReason | null;
  provider: string | null;
  model: string | null;
  promptId: string | null;
  promptVersion: number | null;
  generatedAt: string | null;
  latencyMs: number | null;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  providerState: AiProviderState | null;
  cacheHit: boolean;
}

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
  runtime: ChecklistRuntimeMetadata;
}

export interface ChecklistSection {
  id: string;
  title: string;
  description?: string;
  provenanceKind?: ChecklistQuestionSource;
  collapsedByDefault?: boolean;
  questions: ChecklistQuestion[];
}

export interface ChecklistQuestion {
  id: string;
  text: string;
  type: string;
  required: boolean;
  source: ChecklistQuestionSource;
  provenance: ChecklistQuestionProvenance;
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
