/**
 * LLM adapter interface — all providers implement this contract.
 */

import type {
  ClassificationResult,
  ChecklistResult,
  SummaryResult,
  HandoffResult,
} from "../types/llm.types.js";

export interface ILLMAdapter {
  readonly name: string;

  classifyComplaint(
    chiefComplaint: string,
    options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<ClassificationResult>>;

  generateChecklist(
    chiefComplaint: string,
    category: string,
    options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<ChecklistResult>>;

  generateSummary(
    notes: string,
    options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<SummaryResult>>;

  generateHandoff(
    notes: string,
    options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<HandoffResult>>;
}

export interface LLMCallOptions {
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

export interface LLMAdapterResponse<T> {
  data: T;
  model: string;
  promptId: string;
  promptVersion: number;
  promptTokens: number;
  completionTokens: number;
  tokensUsed: number;
}
