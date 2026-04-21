/**
 * LLM adapter interface — all providers implement this contract.
 */

import type {
  ClassificationResult,
  ChecklistAugmentationInput,
  ChecklistResult,
  SummaryInput,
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
    input: ChecklistAugmentationInput,
    options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<ChecklistResult>>;

  generateSummary(
    input: SummaryInput | string,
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
  cache?: boolean;
  fallbackMode?: "deterministic" | "empty";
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
