/**
 * Adapter factory — resolves the correct LLM adapter by name.
 */

import type { ILLMAdapter } from "../interfaces/llm-adapter.interface.js";
import { MockAdapter } from "./mock.adapter.js";
import { OpenAIAdapter } from "./openai.adapter.js";
import { GeminiAdapter } from "./gemini.adapter.js";

const adapterRegistry: Record<string, () => ILLMAdapter> = {
  mock: () => new MockAdapter(),
  openai: () => new OpenAIAdapter(),
  gemini: () => new GeminiAdapter(),
};

export function createAdapter(name: string): ILLMAdapter {
  const factory = adapterRegistry[name];
  if (!factory) {
    throw new Error(
      `Unknown LLM adapter: "${name}". Available: ${Object.keys(adapterRegistry).join(", ")}`,
    );
  }
  return factory();
}

export function listAdapters(): string[] {
  return Object.keys(adapterRegistry);
}
