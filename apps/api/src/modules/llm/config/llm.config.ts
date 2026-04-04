/**
 * LLM module configuration — provider settings, fallback order, token budgets.
 */

export interface LLMConfig {
  activeProvider: string;
  fallbackOrder: string[];
  primaryTimeoutMs: number;
  secondaryTimeoutMs: number;
  hardWallMs: number;
  circuitBreaker: {
    failureThreshold: number;
    cooldownMs: number;
  };
  tokenBudgets: {
    classification: number;
    checklist: number;
    summary: number;
    handoff: number;
  };
  temperatures: {
    classification: number;
    checklist: number;
    summary: number;
    handoff: number;
  };
}

export function loadLLMConfig(): LLMConfig {
  return {
    activeProvider: process.env.LLM_ADAPTER ?? "mock",
    fallbackOrder: (process.env.LLM_FALLBACK_ORDER ?? "openai,gemini,mock").split(","),
    primaryTimeoutMs: 6000,
    secondaryTimeoutMs: 5000,
    hardWallMs: 8000,
    circuitBreaker: {
      failureThreshold: 3,
      cooldownMs: 5 * 60 * 1000, // 5 minutes
    },
    tokenBudgets: {
      classification: 200,
      checklist: 1000,
      summary: 1500,
      handoff: 1000,
    },
    temperatures: {
      classification: 0.1,
      checklist: 0.3,
      summary: 0.4,
      handoff: 0.2,
    },
  };
}
