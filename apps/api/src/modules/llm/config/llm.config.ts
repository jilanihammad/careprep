/**
 * LLM module configuration — provider settings, fallback order, token budgets.
 */

import type { OpenAIReasoningEffort } from "../adapters/openai.adapter.js";

const LAUNCH_SUPPORTED_PROVIDERS = ["mock", "openai"] as const;
type LaunchProvider = (typeof LAUNCH_SUPPORTED_PROVIDERS)[number];

export interface LLMConfig {
  activeProvider: LaunchProvider;
  fallbackOrder: LaunchProvider[];
  primaryTimeoutMs: number;
  secondaryTimeoutMs: number;
  hardWallMs: number;
  capabilities: {
    classification: boolean;
    checklist: boolean;
    summary: boolean;
    handoff: boolean;
  };
  controls: {
    checklistAugmentationEnabled: boolean;
    summarySynthesisEnabled: boolean;
  };
  openai: {
    apiKey: string | null;
    baseUrl: string;
    models: {
      checklist: string;
      summary?: string;
      handoff: string;
    };
    reasoning?: {
      summary: OpenAIReasoningEffort | null;
      handoff: OpenAIReasoningEffort | null;
    };
  };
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
  warnings: string[];
}

export function loadLLMConfig(): LLMConfig {
  const requestedProvider = normalizeProvider(process.env.LLM_ADAPTER);
  const activeProvider: LaunchProvider = requestedProvider === "openai" ? "openai" : "mock";
  const warnings: string[] = [];

  if (process.env.LLM_ADAPTER && requestedProvider !== activeProvider) {
    warnings.push(
      `Unsupported launch provider "${process.env.LLM_ADAPTER}" requested. Falling back to "${activeProvider}".`,
    );
  }

  const requestedFallbackOrder = (process.env.LLM_FALLBACK_ORDER ?? "openai")
    .split(",")
    .map(normalizeProvider)
    .filter((provider): provider is LaunchProvider => provider !== null);
  const fallbackOrder = deriveFallbackOrder(activeProvider, requestedFallbackOrder);

  if (activeProvider === "openai" && !process.env.OPENAI_API_KEY) {
    warnings.push(
      "OPENAI_API_KEY is missing; AI-assisted surfaces will use deterministic/template fallback.",
    );
  }

  const checklistAugmentationEnabled = parseBooleanEnv(
    process.env.LLM_ENABLE_CHECKLIST_AUGMENTATION,
    true,
  );
  const summarySynthesisEnabled = parseBooleanEnv(
    process.env.LLM_ENABLE_SUMMARY_SYNTHESIS,
    true,
  );

  return {
    activeProvider,
    fallbackOrder,
    primaryTimeoutMs: 6000,
    secondaryTimeoutMs: 5000,
    hardWallMs: 8000,
    capabilities:
      activeProvider === "openai"
        ? {
            classification: false,
            checklist: checklistAugmentationEnabled,
            summary: summarySynthesisEnabled,
            handoff: summarySynthesisEnabled,
          }
        : {
            classification: true,
            checklist: checklistAugmentationEnabled,
            summary: summarySynthesisEnabled,
            handoff: summarySynthesisEnabled,
          },
    controls: {
      checklistAugmentationEnabled,
      summarySynthesisEnabled,
    },
    openai: {
      apiKey: process.env.OPENAI_API_KEY?.trim() || null,
      baseUrl: process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1",
      models: {
        checklist: process.env.OPENAI_MODEL_CHECKLIST?.trim() || "gpt-4.1-mini",
        summary: process.env.OPENAI_MODEL_SUMMARY?.trim() || "gpt-4.1-mini",
        handoff: process.env.OPENAI_MODEL_HANDOFF?.trim() || "gpt-4.1-mini",
      },
      reasoning: {
        summary: parseOpenAIReasoningEffort(process.env.OPENAI_REASONING_EFFORT_SUMMARY, warnings),
        handoff: parseOpenAIReasoningEffort(process.env.OPENAI_REASONING_EFFORT_HANDOFF, warnings),
      },
    },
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
    warnings,
  };
}

function parseOpenAIReasoningEffort(
  value: string | undefined,
  warnings: string[],
): OpenAIReasoningEffort | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  if (OPENAI_REASONING_EFFORTS.includes(normalized as OpenAIReasoningEffort)) {
    return normalized as OpenAIReasoningEffort;
  }
  warnings.push(
    `Unsupported OpenAI reasoning effort "${value}" requested. Ignoring reasoning override.`,
  );
  return null;
}

const OPENAI_REASONING_EFFORTS = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
] as const;

function parseBooleanEnv(value: string | undefined, defaultValue: boolean): boolean {
  if (!value) return defaultValue;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return defaultValue;
}

function normalizeProvider(value: string | undefined): LaunchProvider | null {
  if (!value) return null;
  return LAUNCH_SUPPORTED_PROVIDERS.includes(value.trim() as LaunchProvider)
    ? (value.trim() as LaunchProvider)
    : null;
}

function deriveFallbackOrder(
  activeProvider: LaunchProvider,
  requestedFallbackOrder: LaunchProvider[],
): LaunchProvider[] {
  if (activeProvider === "mock") return ["mock"];

  const deduped = requestedFallbackOrder.filter(
    (provider, index) => requestedFallbackOrder.indexOf(provider) === index,
  );
  const launchOrder = deduped.filter((provider) => provider === "openai");
  return launchOrder.length > 0 ? launchOrder : ["openai"];
}
