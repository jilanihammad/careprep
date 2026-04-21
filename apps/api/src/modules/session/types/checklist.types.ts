import type { ChecklistQuestion, ChecklistSection } from "./session.types.js";

/** Input for the checklist generation pipeline. */
export interface ChecklistGenerationInput {
  sessionId: string;
  facilityId: string;
  complaintCategory: string;
  chiefComplaintText: string;
  mode: string;
  priority: string;
  patientId: string;
}

/** Result from the checklist generation pipeline. */
export interface ChecklistGenerationResult {
  sections: ChecklistSection[];
  source: "llm" | "deterministic" | "merged";
  isEmergency: boolean;
  emergencyProtocol: string | null;
  /** True when LLM timed out or errored and we fell back to deterministic. */
  fallback?: boolean;
  llmRuntime?: {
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
    fallbackReason: string | null;
    providerState: string;
  };
}

/** Intermediate merge input for the checklist merger. */
export interface MergeInput {
  requiredQuestions: ChecklistQuestion[];
  llmQuestions: ChecklistQuestion[];
  autoPopulatedQuestions: ChecklistQuestion[];
  emergencyQuestions: ChecklistQuestion[];
}
