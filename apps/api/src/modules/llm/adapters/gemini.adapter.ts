/**
 * Gemini adapter placeholder — returns mock responses.
 * Will integrate with Gemini API when credentials are configured.
 */

import type {
  ILLMAdapter,
  LLMCallOptions,
  LLMAdapterResponse,
} from "../interfaces/llm-adapter.interface.js";
import type {
  ClassificationResult,
  ChecklistAugmentationInput,
  ChecklistResult,
  SummaryInput,
  SummaryResult,
  HandoffResult,
} from "../types/llm.types.js";

export class GeminiAdapter implements ILLMAdapter {
  readonly name = "gemini";

  async classifyComplaint(
    _chiefComplaint: string,
    _options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<ClassificationResult>> {
    throw new Error("Gemini adapter not configured. Set GEMINI_API_KEY.");
  }

  async generateChecklist(
    _input: ChecklistAugmentationInput,
    _options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<ChecklistResult>> {
    throw new Error("Gemini adapter not configured. Set GEMINI_API_KEY.");
  }

  async generateSummary(
    _input: SummaryInput | string,
    _options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<SummaryResult>> {
    throw new Error("Gemini adapter not configured. Set GEMINI_API_KEY.");
  }

  async generateHandoff(
    _notes: string,
    _options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<HandoffResult>> {
    throw new Error("Gemini adapter not configured. Set GEMINI_API_KEY.");
  }
}
