import type {
  ChecklistGenerationInput,
  ChecklistGenerationResult,
} from "../types/checklist.types.js";

export interface IChecklistEngine {
  generate(input: ChecklistGenerationInput): Promise<ChecklistGenerationResult>;
}
