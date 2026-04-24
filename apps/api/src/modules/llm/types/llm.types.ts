/**
 * Core LLM types for call results and domain outputs.
 */

export interface LLMCallResult<T> {
  data: T;
  provider: string;
  model: string;
  promptId: string;
  promptVersion: number;
  generatedAt: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  tokensUsed: number;
  fallbackUsed: boolean;
  fallbackReason: LLMFallbackReason | null;
  providerState: LLMProviderState;
  cacheHit: boolean;
  outcome: "success" | "fallback" | "disabled" | "blocked" | "error";
  disclaimer: string;
}

export type LLMProviderState = "available" | "unavailable" | "disabled";

export type LLMFallbackReason =
  | "timeout"
  | "provider_error"
  | "validation_failure"
  | "disabled"
  | "invalid_response"
  | "missing_api_key"
  | "invalid_api_key"
  | "safety"
  | "deterministic_fallback"
  | "circuit_open"
  | "deterministic_only";

export interface ClassificationResult {
  complaintCategory: ComplaintCategory;
  confidence: number;
  reasoning: string;
}

export interface ChecklistAugmentationInput {
  chiefComplaint: string;
  category: ComplaintCategory;
  mode: "RAPID" | "FULL";
  priority: "ROUTINE" | "URGENT" | "STAT";
  patient: {
    ageBand: string | null;
    codeStatus: string | null;
    allergiesSummary: string | null;
  };
  guardrails: {
    status: "READY" | "READY_WITH_WARNINGS" | "BLOCKED" | "OVERRIDE";
    blockers: Array<{ code: string; message: string }>;
    warnings: Array<{ code: string; message: string }>;
  };
  recentSessions: Array<{
    occurredAt: string;
    complaint: string;
    category: string;
    priority: string;
    status: string;
  }>;
}

export type ChecklistQuestionType =
  | "FREE_TEXT"
  | "YES_NO"
  | "NUMERIC"
  | "MULTI_SELECT"
  | "SELECT"
  | "TIMESTAMP"
  | "SCALE";

export interface ChecklistQuestion {
  text: string;
  type: ChecklistQuestionType;
  required: boolean;
  options?: string[];
  suggestionReason?: string;
}

export interface ChecklistSection {
  title: string;
  questions: ChecklistQuestion[];
}

export interface ChecklistResult {
  complaintCategory: ComplaintCategory;
  sections: ChecklistSection[];
}

export interface SummaryInput {
  patient: {
    name?: string | null;
    room?: string | null;
    mrn?: string | null;
    ageBand: string | null;
    codeStatus: string | null;
    allergiesSummary: string | null;
  };
  currentConcern?: {
    complaint: string;
    mode: "RAPID" | "FULL";
    priority: "ROUTINE" | "URGENT" | "STAT";
    recommendation: string | null;
    fallbackDecisionNeeded: string;
  } | null;
  bedsideFacts?: {
    vitals: Array<{ label: string; value: string }>;
    positives: string[];
    negatives: string[];
    answeredResponses: Array<{ label: string; section: string; value: string }>;
  } | null;
  chartContext?: {
    diagnoses: string[];
    medications: string[];
    recentChanges: string[];
    recentEvents: string[];
    baseline: string[];
    trends: string[];
  } | null;
  derivedContext?: {
    keyPositives: string[];
    keyNegatives: string[];
    changedFromBaseline: string[];
    riskFactors: string[];
    missingCriticalData: string[];
  } | null;
  sectionAvailability?: {
    chartContext: "available" | "unavailable" | "suppressed";
    changedFromBaseline: "available" | "unavailable" | "suppressed";
    communication: "available" | "unavailable" | "suppressed";
  } | null;
  complaint?: string;
  mode?: "RAPID" | "FULL";
  priority?: "ROUTINE" | "URGENT" | "STAT";
  vitals?: Array<{ label: string; value: string }>;
  answeredResponses?: Array<{ label: string; section: string; value: string }>;
  urgencySupportFacts?: string[];
  missingCriticalData?: string[];
  warnings?: string[];
  clinicianRecommendation?: string | null;
}

export interface SummaryResult {
  summary?: string;
  keyFindings?: string[];
  urgencyLevel?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  providerBrief?: string | null;
  clinicalSynthesis?: {
    keyFindings?: string[];
    urgencyRationale?: string[];
    conciseNarrative?: string;
  } | null;
  communication?: {
    sbar?: {
      situation?: string;
      background?: string;
      assessment?: string;
    } | null;
    messageDraft?: {
      opening?: string;
      clinicalUpdate?: string;
    } | null;
    chartNoteDraft?: {
      subjective?: string;
      objective?: string;
      assessment?: string;
    } | null;
  } | null;
}

export interface HandoffResult {
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
}

export const COMPLAINT_CATEGORIES = [
  "SHORTNESS_OF_BREATH",
  "CHEST_PAIN",
  "FEVER",
  "FALL",
  "MENTAL_STATUS_CHANGE",
  "PAIN",
  "MEDICATION_ISSUE",
  "WOUND_CONCERN",
  "ABNORMAL_VITALS",
  "BEHAVIORAL_CONCERN",
  "NAUSEA_VOMITING",
  "URINARY_CONCERN",
  "SKIN_INTEGRITY",
  "GI_CONCERN",
  "REFUSAL_OF_CARE",
  "OTHER",
] as const;

export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const DISCLAIMER =
  "This checklist is AI-generated and should be reviewed by clinical staff.";
