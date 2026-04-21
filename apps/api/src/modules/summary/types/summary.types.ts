import type {
  SummaryOutput as SharedSummaryOutput,
  SummaryArtifact as PersistedSummaryArtifact,
  SummaryContentSource,
  SummaryArtifactState,
  GuardrailFinding,
  Readiness,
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
    complaint: string;
    mode: "RAPID" | "FULL";
    priority: "ROUTINE" | "URGENT" | "STAT";
    patient: {
      ageBand: string | null;
      codeStatus: string | null;
      allergiesSummary: string | null;
    };
    vitals: Array<{ label: string; value: string }>;
    answeredResponses: Array<{ label: string; section: string; value: string }>;
    urgencySupportFacts: string[];
    missingCriticalData: string[];
    warnings: string[];
    clinicianRecommendation: string | null;
  };
}

export interface ArtifactStatus {
  state: SummaryArtifactState;
  source: SummaryContentSource;
  fallbackUsed: boolean;
  fallbackReason: string | null;
}

export interface GenerateSummaryInput {
  sessionId: string;
  userId: string;
  nurseRecommendation?: string;
}

export type SummarySessionState = "NO_ARTIFACT" | "GENERATING" | "READY" | "GENERATION_BLOCKED";
