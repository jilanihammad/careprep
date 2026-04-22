/**
 * Adapter factory — resolves the correct LLM adapter by name.
 */

import type { ILLMAdapter } from "../interfaces/llm-adapter.interface.js";
import { MockAdapter } from "./mock.adapter.js";
import {
  OpenAIAdapter,
  type OpenAIAdapterConfig,
  type OpenAIReasoningEffort,
} from "./openai.adapter.js";
import { GeminiAdapter } from "./gemini.adapter.js";

export interface AdapterFactoryConfig {
  openai?: OpenAIAdapterConfig;
}

const adapterRegistry: Record<string, (config?: AdapterFactoryConfig) => ILLMAdapter> = {
  mock: () => new MockAdapter(),
  openai: (config) =>
    new OpenAIAdapter(
      config?.openai ?? {
        apiKey: process.env.OPENAI_API_KEY?.trim() || null,
        baseUrl: process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1",
        models: {
          checklist: process.env.OPENAI_MODEL_CHECKLIST?.trim() || "gpt-4.1-mini",
          summary: process.env.OPENAI_MODEL_SUMMARY?.trim() || "gpt-4.1-mini",
          handoff: process.env.OPENAI_MODEL_HANDOFF?.trim() || "gpt-4.1-mini",
        },
        reasoning: {
          summary: normalizeReasoningEffort(process.env.OPENAI_REASONING_EFFORT_SUMMARY),
          handoff: normalizeReasoningEffort(process.env.OPENAI_REASONING_EFFORT_HANDOFF),
        },
      },
    ),
  gemini: () => new GeminiAdapter(),
};

export function createAdapter(name: string, config?: AdapterFactoryConfig): ILLMAdapter {
  const factory = adapterRegistry[name];
  if (!factory) {
    throw new Error(
      `Unknown LLM adapter: "${name}". Available: ${Object.keys(adapterRegistry).join(", ")}`,
    );
  }
  return factory(config);
}

export function listAdapters(): string[] {
  return Object.keys(adapterRegistry);
}

function normalizeReasoningEffort(value: string | undefined): OpenAIReasoningEffort | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  return ["none", "minimal", "low", "medium", "high", "xhigh"].includes(normalized)
    ? (normalized as OpenAIReasoningEffort)
    : null;
}
