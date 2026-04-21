import type {
  ChecklistQuestion,
  ChecklistRuntimeMetadata,
  ChecklistSection,
} from "./session.types.js";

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
  runtime: ChecklistRuntimeMetadata;
}

/** Intermediate merge input for the checklist merger. */
export interface MergeInput {
  requiredQuestions: ChecklistQuestion[];
  optionalBankQuestions: ChecklistQuestion[];
  aiSuggestedQuestions: ChecklistQuestion[];
  autoPopulatedQuestions: ChecklistQuestion[];
  emergencyQuestions: ChecklistQuestion[];
}
