import type {
  SummaryOutput as SharedSummaryOutput,
  SummaryArtifact as PersistedSummaryArtifact,
  SummaryContentSource,
  SummaryArtifactState,
  GuardrailFinding,
  Readiness,
  SummaryChartContext,
  SummaryDerivedContext,
  SummaryListItem,
  SummarySectionAvailabilityState,
} from "@careprep/shared";

export type SummaryOutput = SharedSummaryOutput;
export type SummaryRouteState = SummaryOutput["state"];
export type SummaryArtifact = PersistedSummaryArtifact;
export type SbarSection = "situation" | "background" | "assessment" | "recommendation";
export interface SbarHandoff {
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
}
export const SBAR_SECTIONS: readonly SbarSection[] = [
  "situation",
  "background",
  "assessment",
  "recommendation",
] as const;
export const SBAR_MAX_CHARS = 800;

export interface SummaryAnsweredResponse {
  questionId: string;
  label: string;
  section: string;
  value: string;
  required: boolean;
}

export interface SummaryGenerationInput {
  sourceFacts: {
    patientName: string | null;
    patientRoom: string | null;
    patientMrn: string | null;
    chiefComplaint: string;
    mode: "RAPID" | "FULL";
    priority: "ROUTINE" | "URGENT" | "STAT";
    vitals: SummaryAnsweredResponse[];
    answeredResponses: SummaryAnsweredResponse[];
    urgencySupportFacts: string[];
  };
  guardrails: {
    status: Readiness["status"];
    missingCriticalData: GuardrailFinding[];
    warnings: GuardrailFinding[];
    overrideInfo?: Readiness["overrideInfo"];
    emergency: Readiness["emergency"];
  };
  promptContext: {
    patient: {
      name?: string | null;
      room?: string | null;
      mrn?: string | null;
      ageBand: string | null;
      codeStatus: string | null;
      allergiesSummary: string | null;
    };
    currentConcern: {
      complaint: string;
      mode: "RAPID" | "FULL";
      priority: "ROUTINE" | "URGENT" | "STAT";
      recommendation: string | null;
      fallbackDecisionNeeded: string;
    };
    bedsideFacts: {
      vitals: Array<{ label: string; value: string }>;
      positives: string[];
      negatives: string[];
      answeredResponses: Array<{ label: string; section: string; value: string }>;
    };
    chartContext: {
      diagnoses: string[];
      medications: string[];
      recentChanges: string[];
      recentEvents: string[];
      baseline: string[];
      trends: string[];
    };
    derivedContext: {
      keyPositives: string[];
      keyNegatives: string[];
      changedFromBaseline: string[];
      riskFactors: string[];
      missingCriticalData: string[];
    };
    sectionAvailability: {
      chartContext: SummarySectionAvailabilityState;
      changedFromBaseline: SummarySectionAvailabilityState;
      communication: SummarySectionAvailabilityState;
    };
  };
}

export interface SummaryChartContextAdapterGroup {
  items: SummaryListItem[];
  availability: SummarySectionAvailabilityState;
  note: string | null;
}

export interface ClinicalSummaryPacket {
  patient: {
    name: string | null;
    room: string | null;
    mrn: string | null;
    ageBand: string | null;
    codeStatus: string | null;
    allergiesSummary: string | null;
  };
  currentConcern: {
    complaint: string;
    mode: "RAPID" | "FULL";
    priority: "ROUTINE" | "URGENT" | "STAT";
    recommendation: string | null;
    fallbackDecisionNeeded: string;
  };
  bedsideFacts: {
    vitals: SummaryAnsweredResponse[];
    answeredResponses: SummaryAnsweredResponse[];
  };
  chartContext: SummaryChartContext;
  sectionAvailability: {
    chartContext: SummarySectionAvailabilityState;
    changedFromBaseline: SummarySectionAvailabilityState;
    communication: SummarySectionAvailabilityState;
  };
}

export type SummaryDerivedContextAdapter = SummaryDerivedContext;

export interface ArtifactStatus {
  state: SummaryArtifactState;
  source: SummaryContentSource;
  fallbackUsed: boolean;
  fallbackReason: string | null;
}

export interface GenerateSummaryInput {
  sessionId: string;
  facilityId?: string;
  userId: string;
  nurseRecommendation?: string;
}

export type SummarySessionState = "NO_ARTIFACT" | "GENERATING" | "READY" | "GENERATION_BLOCKED";
