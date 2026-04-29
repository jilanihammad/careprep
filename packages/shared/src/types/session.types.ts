/** Session and checklist types shared between API and web. */

import type { AiRuntimeMetadata } from "./ai.types.js";

export type AnswerType =
  | "text"
  | "number"
  | "boolean"
  | "select"
  | "multi-select"
  | "timestamp";

/** Maps backend question types (Prisma AnswerType) to frontend display types. */
const QUESTION_TYPE_MAP: Record<string, AnswerType> = {
  FREE_TEXT: "text",
  NUMERIC: "number",
  YES_NO: "boolean",
  SELECT: "select",
  MULTI_SELECT: "multi-select",
  TIMESTAMP: "timestamp",
};

/** Convert a backend answer type to its frontend display type. */
export function mapQuestionType(backendType: string): AnswerType {
  return QUESTION_TYPE_MAP[backendType] ?? "text";
}

export type ChecklistQuestionProvenanceKind =
  | "required"
  | "emergency"
  | "optional_bank"
  | "ai_suggested"
  | "auto_populated";

export interface ChecklistQuestionProvenance {
  kind: ChecklistQuestionProvenanceKind;
  provider?: string;
  generatedAt?: string;
  suggestionReason?: string;
}

export interface ChecklistRuntimeMetadata extends AiRuntimeMetadata {
  aiSuggestionsPresent: boolean;
  aiSuggestionCount: number;
}

export interface ChecklistQuestion {
  id: string;
  text: string;
  type: AnswerType;
  required: boolean;
  source?: ChecklistQuestionProvenanceKind;
  provenance?: ChecklistQuestionProvenance;
  options?: string[];
  ehrValue?: string;
  answer?: unknown;
}

export interface ChecklistSection {
  id: string;
  title: string;
  description?: string;
  provenanceKind?: ChecklistQuestionProvenanceKind;
  collapsedByDefault?: boolean;
  questions: ChecklistQuestion[];
}

export interface ChecklistItem {
  version: number;
  sections: ChecklistSection[];
  source?: "llm" | "deterministic" | "merged";
  generatedAt?: string;
  runtime?: ChecklistRuntimeMetadata;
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

export type GuardrailStatus = "READY" | "READY_WITH_WARNINGS" | "BLOCKED" | "OVERRIDE";

export interface GuardrailFinding {
  code: string;
  message: string;
  label: string;
  section: string;
  questionId?: string;
}

export interface GuardrailProceedState {
  summaryGeneration: "allowed" | "requires_override" | "blocked";
}

export interface GuardrailOverrideInfo {
  userId: string;
  actorLabel: string;
  reason: string;
  timestamp: string;
}

export interface GuardrailEmergencyInfo {
  active: boolean;
  protocol: string | null;
}

export type ReadinessSeverity = "low" | "medium" | "high" | "critical";

export interface ReadinessFlag {
  type: string;
  message: string;
  severity: ReadinessSeverity;
}

export interface GuardrailState {
  status?: GuardrailStatus;
  blockers?: GuardrailFinding[];
  warnings?: GuardrailFinding[];
  proceed?: GuardrailProceedState;
  overrideInfo?: GuardrailOverrideInfo;
  evaluatedAt?: string;
  score: number;
  maxScore: number;
  emergency?: GuardrailEmergencyInfo;
}

export interface ReadinessState extends Partial<GuardrailState> {
  /**
   * Legacy fields kept temporarily so existing mock/local preview code and
   * older UI tests can coexist during the guardrail migration.
   */
  score: number;
  maxScore: number;
  ready?: boolean;
  missingRequired?: string[];
  flags?: ReadinessFlag[];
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

export type ChecklistExtractionReviewStatus = "ready" | "needs_review" | "conflict" | "invalid";

export interface ChecklistExtractionSuggestion {
  id: string;
  questionId: string;
  questionText: string;
  sectionTitle: string;
  answerType: AnswerType;
  proposedValue: unknown;
  displayValue: string;
  confidence: number;
  reviewStatus: ChecklistExtractionReviewStatus;
  sourceSpan: string;
  rationale: string;
  validationError: string | null;
  replacesExisting: boolean;
  existingValue: unknown;
  defaultSelected: boolean;
}

export interface ChecklistExtractionResult {
  sessionId: string;
  extractedAt: string;
  providerState: "deterministic" | "ai_unavailable";
  suggestions: ChecklistExtractionSuggestion[];
  unmappedFacts: string[];
}
