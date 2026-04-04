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
}

/** Intermediate merge input for the checklist merger. */
export interface MergeInput {
  requiredQuestions: ChecklistQuestion[];
  llmQuestions: ChecklistQuestion[];
  autoPopulatedQuestions: ChecklistQuestion[];
  emergencyQuestions: ChecklistQuestion[];
}
