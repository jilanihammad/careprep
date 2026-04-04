/**
 * OpenAI adapter placeholder — returns mock responses.
 * Will integrate with OpenAI API when credentials are configured.
 */

import type {
  ILLMAdapter,
  LLMCallOptions,
  LLMAdapterResponse,
} from "../interfaces/llm-adapter.interface.js";
import type {
  ClassificationResult,
  ChecklistResult,
  SummaryResult,
  HandoffResult,
} from "../types/llm.types.js";

export class OpenAIAdapter implements ILLMAdapter {
  readonly name = "openai";

  async classifyComplaint(
    _chiefComplaint: string,
    _options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<ClassificationResult>> {
    throw new Error("OpenAI adapter not configured. Set OPENAI_API_KEY.");
  }

  async generateChecklist(
    _chiefComplaint: string,
    _category: string,
    _options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<ChecklistResult>> {
    throw new Error("OpenAI adapter not configured. Set OPENAI_API_KEY.");
  }

  async generateSummary(
    _notes: string,
    _options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<SummaryResult>> {
    throw new Error("OpenAI adapter not configured. Set OPENAI_API_KEY.");
  }

  async generateHandoff(
    _notes: string,
    _options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<HandoffResult>> {
    throw new Error("OpenAI adapter not configured. Set OPENAI_API_KEY.");
  }
}
