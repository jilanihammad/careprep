import type {
  AiArtifactType,
  AiOutcome,
  AiFallbackReason,
  AiProviderState,
} from "./ai.types.js";
import type {
  GuardrailEmergencyInfo,
  GuardrailFinding,
  GuardrailOverrideInfo,
  GuardrailStatus,
} from "./session.types.js";

export type SummaryRouteState = "NO_ARTIFACT" | "GENERATING" | "READY" | "GENERATION_BLOCKED";

export type SummaryContentSource =
  | "deterministic"
  | "clinician_authored"
  | "ai_generated"
  | "template_fallback";

export type SummaryArtifactState = "generated" | "fallback" | "omitted";
export type SummarySectionAvailabilityState = "available" | "unavailable" | "suppressed";
export type SummaryOmissionSeverity = "blocking" | "important" | "unavailable";

export interface SummaryFactItem {
  label: string;
  value: string;
  section: string;
  questionId?: string;
}

export interface SummarySourceFacts {
  patientName: string | null;
  patientRoom: string | null;
  patientMrn: string | null;
  chiefComplaint: string;
  mode: "RAPID" | "FULL";
  priority: "ROUTINE" | "URGENT" | "STAT";
  vitals: SummaryFactItem[];
  answeredResponses: SummaryFactItem[];
  urgencySupportFacts: string[];
}

export interface SummaryGuardrails {
  status: GuardrailStatus;
  missingCriticalData: GuardrailFinding[];
  warnings: GuardrailFinding[];
  overrideInfo?: GuardrailOverrideInfo;
  emergency: GuardrailEmergencyInfo;
}

export interface SummaryListItem {
  text: string;
  source: SummaryContentSource;
}

export interface SummaryTextBlock {
  text: string;
  source: SummaryContentSource;
}

export interface SummaryArtifactText extends SummaryTextBlock {
  state: SummaryArtifactState;
}

export interface SummaryListBlock {
  items: SummaryListItem[];
  state: SummaryArtifactState;
}

export interface SummaryMissingItem extends SummaryListItem {
  severity: SummaryOmissionSeverity;
}

export interface SummaryMissingListBlock {
  items: SummaryMissingItem[];
  state: SummaryArtifactState;
}

export interface SummaryClinicalSynthesis {
  keyFindings: SummaryListBlock;
  urgencyRationale: SummaryListBlock;
  conciseNarrative: SummaryTextBlock;
}

export interface SummaryCommunicationSegment {
  key: string;
  label: string;
  text: string;
  source: SummaryContentSource;
}

export interface SummaryCommunicationDraft {
  label: string;
  state: SummaryArtifactState;
  segments: SummaryCommunicationSegment[];
  text: string;
}

export interface SummaryCommunication {
  sbar: SummaryCommunicationDraft;
  messageDraft: SummaryCommunicationDraft | null;
  chartNoteDraft: SummaryCommunicationDraft | null;
}

export interface SummaryDerivedContext {
  keyPositives: SummaryListBlock;
  keyNegatives: SummaryListBlock;
  changedFromBaseline: SummaryListBlock;
  riskFactors: SummaryListBlock;
  missingCriticalData: SummaryMissingListBlock;
}

export interface SummaryChartContextGroup {
  items: SummaryListItem[];
  availability: SummarySectionAvailabilityState;
  note: string | null;
}

export interface SummaryChartContext {
  diagnoses: SummaryChartContextGroup;
  medications: SummaryChartContextGroup;
  recentChanges: SummaryChartContextGroup;
  recentEvents: SummaryChartContextGroup;
  baseline: SummaryChartContextGroup;
  trends: SummaryChartContextGroup;
}

export interface SummaryClinicianAuthored {
  recommendation: string | null;
  status: "provided" | "awaiting_clinician_recommendation";
  updatedAt: string | null;
  providerResponse?: {
    text: string | null;
    status: "provided" | "awaiting_provider_response";
    updatedAt: string | null;
    userId: string | null;
  };
}

export interface SummaryArtifactProvenance {
  artifactType: Exclude<AiArtifactType, "checklist_augmentation">;
  state: SummaryArtifactState;
  source: SummaryContentSource;
  outcome: AiOutcome;
  fallbackUsed: boolean;
  fallbackReason: AiFallbackReason | null;
}

export interface SummaryProvenance {
  artifactType: "clinical_synthesis";
  version: number;
  generatedAt: string | null;
  updatedAt: string | null;
  provider: string | null;
  model: string | null;
  promptId: string | null;
  promptVersion: number | null;
  providerState: AiProviderState | null;
  latencyMs: number | null;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  cacheHit: boolean;
  outcome: AiOutcome;
  fallbackUsed: boolean;
  fallbackReason: AiFallbackReason | null;
  artifactStates: {
    clinicalSynthesis: SummaryArtifactProvenance;
    sbar: SummaryArtifactProvenance;
    messageDraft: SummaryArtifactProvenance;
    chartNoteDraft: SummaryArtifactProvenance;
  };
}

export interface SummaryLegacyViews {
  summaryText: string | null;
  handoffText: string | null;
}

export interface SummaryOutput {
  sessionId: string;
  state: SummaryRouteState;
  sourceFacts: SummarySourceFacts;
  guardrails: SummaryGuardrails;
  providerBrief: SummaryArtifactText | null;
  decisionNeeded: SummaryArtifactText | null;
  derivedContext: SummaryDerivedContext | null;
  chartContext: SummaryChartContext | null;
  clinicalSynthesis: SummaryClinicalSynthesis | null;
  communication: SummaryCommunication | null;
  clinicianAuthored: SummaryClinicianAuthored;
  provenance: SummaryProvenance;
  legacy: SummaryLegacyViews;
}

export interface SBARSection {
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
}

export interface SBARSummary {
  sbar: SBARSection;
  generatedAt: string;
  modelVersion: string;
}
