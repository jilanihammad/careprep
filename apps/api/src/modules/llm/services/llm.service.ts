/** LLM orchestration — fallback chain, retry, cost tracking, observability. */
import type { ILLMAdapter } from "../interfaces/llm-adapter.interface.js";
import type {
  LLMCallResult,
  ClassificationResult,
  ChecklistAugmentationInput,
  ChecklistResult,
  SummaryInput,
  SummaryResult,
  HandoffResult,
  ComplaintCategory,
  LLMFallbackReason,
} from "../types/llm.types.js";
import { DISCLAIMER } from "../types/llm.types.js";
import type { SafetyService } from "./safety.service.js";
import type { FallbackService } from "./fallback.service.js";
import { LLMCacheService } from "./llm-cache.service.js";
import { RateLimiterService } from "./rate-limiter.service.js";
import type { LLMConfig } from "../config/llm.config.js";
import { getFallbackChecklist } from "../fallback-checklists/index.js";
import { createAdapter } from "../adapters/adapter.factory.js";
import { getActivePrompt } from "../prompts/prompt-registry.js";
import { isLLMProviderError } from "../errors/llm-provider.error.js";

type Outcome = "success" | "disabled" | "blocked" | "error" | "timeout" | "fallback";
interface CallLog {
  provider: string;
  model: string;
  promptId: string | null;
  promptVersion: number | null;
  generatedAt: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  outcome: Outcome;
  fallbackUsed: boolean;
  fallbackReason: LLMFallbackReason | null;
  providerState: "available" | "unavailable" | "disabled";
  cacheHit: boolean;
}

export class LLMService {
  private readonly config: LLMConfig;
  private readonly safetyService: SafetyService;
  private readonly fallbackService: FallbackService;
  private readonly adapters: Map<string, ILLMAdapter>;
  readonly cacheService: LLMCacheService;
  readonly rateLimiter: RateLimiterService;

  constructor(config: LLMConfig, safetyService: SafetyService, fallbackService: FallbackService) {
    this.config = config;
    this.safetyService = safetyService;
    this.fallbackService = fallbackService;
    this.adapters = new Map();
    this.cacheService = new LLMCacheService();
    this.rateLimiter = new RateLimiterService();

    // Pre-create adapters for fallback chain
    for (const name of config.fallbackOrder) {
      this.adapters.set(
        name,
        createAdapter(name, {
          openai: config.openai,
        }),
      );
    }
  }

  async classifyComplaint(
    chiefComplaint: string,
    facilityId?: string,
  ): Promise<LLMCallResult<ClassificationResult>> {
    this.assertCapabilityEnabled("classification");
    const prompt = getActivePrompt("classify-complaint");
    const cacheKey = this.cacheService.buildKey(
      `${prompt.id}-v${prompt.version}`,
      "classify",
      chiefComplaint,
    );
    const cached = this.cacheService.get<ClassificationResult>(cacheKey);
    if (cached) {
      return {
        latencyMs: 0,
        cacheHit: true,
        disclaimer: DISCLAIMER,
        ...cached,
      };
    }

    if (facilityId) {
      const rl = this.rateLimiter.checkRateLimit(facilityId);
      if (!rl.allowed) throw new Error(rl.reason);
    }

    const result = await this.executeWithFallback("classification", async (adapter, timeoutMs) => {
      const resp = await this.withTimeout(
        adapter.classifyComplaint(chiefComplaint, {
          maxTokens: this.config.tokenBudgets.classification,
          temperature: this.config.temperatures.classification,
          timeoutMs,
        }),
        timeoutMs,
      );
      return resp;
    });
    if (!result.fallbackUsed) {
      this.cacheService.set(cacheKey, this.toCacheEntry(result));
    }
    if (facilityId) this.rateLimiter.recordCall(facilityId, result.tokensUsed);
    return result;
  }

  async generateChecklist(
    input: ChecklistAugmentationInput,
    facilityId?: string,
    options?: {
      timeoutMs?: number;
      cache?: boolean;
      fallbackMode?: "deterministic" | "empty";
    },
  ): Promise<LLMCallResult<ChecklistResult>> {
    if (!this.config.controls.checklistAugmentationEnabled) {
      return this.buildDisabledChecklistResult(input.category);
    }

    const prompt = getActivePrompt("generate-checklist");
    const shouldUseCache = options?.cache !== false;
    const cacheKey = this.cacheService.buildKey(
      `${prompt.id}-v${prompt.version}`,
      input.category,
      input,
    );
    if (shouldUseCache) {
      const cached = this.cacheService.get<ChecklistResult>(cacheKey);
      if (cached) {
        return {
          latencyMs: 0,
          disclaimer: DISCLAIMER,
          cacheHit: true,
          ...cached,
        };
      }
    }

    if (facilityId) {
      const rl = this.rateLimiter.checkRateLimit(facilityId);
      if (!rl.allowed) throw new Error(rl.reason);
    }

    const result = await this.executeWithFallback(
      "checklist",
      async (adapter, timeoutMs) => {
        const resp = await this.withTimeout(
          adapter.generateChecklist(input, {
            maxTokens: this.config.tokenBudgets.checklist,
            temperature: this.config.temperatures.checklist,
            timeoutMs,
          }),
          timeoutMs,
        );
        return resp;
      },
      input.category,
      options?.timeoutMs,
      undefined,
      options?.fallbackMode ?? "deterministic",
    );
    if (shouldUseCache && !result.fallbackUsed) {
      this.cacheService.set(cacheKey, this.toCacheEntry(result));
    }
    if (facilityId) this.rateLimiter.recordCall(facilityId, result.tokensUsed);
    return result;
  }

  async generateSummary(
    input: SummaryInput | string,
    facilityId?: string,
  ): Promise<LLMCallResult<SummaryResult>> {
    if (!this.config.controls.summarySynthesisEnabled) {
      return this.buildDisabledSummaryResult();
    }
    const prompt = getActivePrompt("generate-summary");
    const cacheKey = this.cacheService.buildKey(`${prompt.id}-v${prompt.version}`, "summary", input);
    const cached = this.cacheService.get<SummaryResult>(cacheKey);
    if (cached) {
      return {
        latencyMs: 0,
        disclaimer: DISCLAIMER,
        cacheHit: true,
        ...cached,
      };
    }

    if (facilityId) {
      const rl = this.rateLimiter.checkRateLimit(facilityId);
      if (!rl.allowed) throw new Error(rl.reason);
    }

    const result = await this.executeWithFallback("summary", async (adapter, timeoutMs) => {
      const resp = await this.withTimeout(
        adapter.generateSummary(input, {
          maxTokens: this.config.tokenBudgets.summary,
          temperature: this.config.temperatures.summary,
          timeoutMs,
        }),
        timeoutMs,
      );
      return resp;
    });
    if (!result.fallbackUsed) {
      this.cacheService.set(cacheKey, this.toCacheEntry(result));
    }
    if (facilityId) this.rateLimiter.recordCall(facilityId, result.tokensUsed);
    return result;
  }

  async generateHandoff(
    notes: string,
    facilityId?: string,
    options?: { timeoutMs?: number; allowMockFallback?: boolean },
  ): Promise<LLMCallResult<HandoffResult>> {
    const prompt = getActivePrompt("generate-handoff");
    const cacheKey = this.cacheService.buildKey(`${prompt.id}-v${prompt.version}`, "handoff", notes);
    const cached = this.cacheService.get<HandoffResult>(cacheKey);
    if (cached) {
      return {
        latencyMs: 0,
        disclaimer: DISCLAIMER,
        cacheHit: true,
        ...cached,
      };
    }

    if (facilityId) {
      const rl = this.rateLimiter.checkRateLimit(facilityId);
      if (!rl.allowed) throw new Error(rl.reason);
    }

    const providerChain =
      options?.allowMockFallback === false && this.config.activeProvider === "openai"
        ? ["openai"]
        : this.config.fallbackOrder;
    const result = await this.executeWithFallback(
      "handoff",
      async (adapter, timeoutMs) => {
        const resp = await this.withTimeout(
          adapter.generateHandoff(notes, {
            maxTokens: this.config.tokenBudgets.handoff,
            temperature: this.config.temperatures.handoff,
            timeoutMs,
          }),
          timeoutMs,
        );
        return resp;
      },
      undefined,
      options?.timeoutMs,
      providerChain,
    );
    if (!result.fallbackUsed) {
      this.cacheService.set(cacheKey, this.toCacheEntry(result));
    }
    if (facilityId) this.rateLimiter.recordCall(facilityId, result.tokensUsed);
    return result;
  }

  private async executeWithFallback<T>(
    outputType: string,
    callFn: (
      adapter: ILLMAdapter,
      timeoutMs: number,
    ) => Promise<{
      data: T;
      model: string;
      promptId: string;
      promptVersion: number;
      promptTokens: number;
      completionTokens: number;
      tokensUsed: number;
    }>,
    fallbackCategory?: ComplaintCategory,
    overallTimeoutMs?: number,
    providerChain?: readonly string[],
    checklistFallbackMode: "deterministic" | "empty" = "deterministic",
  ): Promise<LLMCallResult<T>> {
    const wallStart = Date.now();
    const hardWallMs = Math.min(this.config.hardWallMs, overallTimeoutMs ?? this.config.hardWallMs);
    const timeouts = [this.config.primaryTimeoutMs, this.config.secondaryTimeoutMs];
    let attemptIndex = 0;
    let fallbackReason: LLMFallbackReason | null = null;
    let providerState: "available" | "unavailable" | "disabled" = "available";

    for (const providerName of providerChain ?? this.config.fallbackOrder) {
      if (this.fallbackService.isOpen(providerName)) continue;

      const elapsed = Date.now() - wallStart;
      const adapter = this.adapters.get(providerName);
      if (!adapter) continue;

      const remainingBudgetMs = hardWallMs - elapsed;
      const timeoutMs = Math.min(
        timeouts[attemptIndex] ?? this.config.secondaryTimeoutMs,
        Math.max(1, remainingBudgetMs),
      );
      attemptIndex++;
      const callStart = Date.now();
      const generatedAt = new Date().toISOString();

      try {
        const result = await callFn(adapter, timeoutMs);
        const latencyMs = Date.now() - callStart;

        // Safety filter
        const safety = this.safetyService.validate(outputType, result.data);
        if (!safety.passed) {
          this.log({
            provider: providerName,
            model: result.model,
            promptId: result.promptId,
            promptVersion: result.promptVersion,
            generatedAt,
            latencyMs,
            promptTokens: result.promptTokens,
            completionTokens: result.completionTokens,
            totalTokens: result.tokensUsed,
          outcome: "error",
          fallbackUsed: false,
          fallbackReason: "safety",
          providerState: "unavailable",
          cacheHit: false,
        });
          fallbackReason = "safety";
          providerState = "unavailable";
          continue;
        }

        this.fallbackService.recordSuccess(providerName);
        this.log({
          provider: providerName,
          model: result.model,
          promptId: result.promptId,
          promptVersion: result.promptVersion,
          generatedAt,
          latencyMs,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          totalTokens: result.tokensUsed,
          outcome: "success",
          fallbackUsed: attemptIndex > 1,
          fallbackReason,
          providerState,
          cacheHit: false,
        });

        return {
          data: result.data,
          provider: providerName,
          model: result.model,
          promptId: result.promptId,
          promptVersion: result.promptVersion,
          generatedAt,
          latencyMs,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          totalTokens: result.tokensUsed,
          tokensUsed: result.tokensUsed,
          fallbackUsed: attemptIndex > 1,
          fallbackReason,
          providerState,
          cacheHit: false,
          outcome: attemptIndex > 1 ? "fallback" : "success",
          disclaimer: DISCLAIMER,
        };
      } catch (error) {
        const latencyMs = Date.now() - callStart;
        this.fallbackService.recordFailure(providerName);
        fallbackReason = this.mapFallbackReason(error);
        providerState =
          isLLMProviderError(error) && error.code === "unsupported_capability"
            ? "disabled"
            : "unavailable";
        this.log({
          provider: providerName,
          model: "unknown",
          promptId: null,
          promptVersion: null,
          generatedAt,
          latencyMs,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          outcome: fallbackReason === "timeout" ? "timeout" : "error",
          fallbackUsed: false,
          fallbackReason,
          providerState,
          cacheHit: false,
        });
      }
    }

    // All providers failed — use deterministic fallback if available
    if (outputType === "checklist" && fallbackCategory) {
      const finalFallbackReason =
        fallbackReason ??
        ((providerChain ?? this.config.fallbackOrder).every((providerName) =>
          this.fallbackService.isOpen(providerName),
        )
          ? "circuit_open"
          : "deterministic_fallback");
      const deterministicData =
        checklistFallbackMode === "empty"
          ? ({
              complaintCategory: fallbackCategory,
              sections: [],
            } as unknown as T)
          : (getFallbackChecklist(fallbackCategory) as unknown as T);
      return {
        data: deterministicData,
        provider: "deterministic",
        model: checklistFallbackMode === "empty" ? "empty-fallback-v1" : "fallback-v1",
        promptId:
          checklistFallbackMode === "empty"
            ? "checklist-empty-fallback"
            : "deterministic-fallback",
        promptVersion: 1,
        generatedAt: new Date().toISOString(),
        latencyMs: Date.now() - wallStart,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        tokensUsed: 0,
        fallbackUsed: true,
        fallbackReason: finalFallbackReason,
        providerState,
        cacheHit: false,
        outcome: "fallback",
        disclaimer: DISCLAIMER,
      };
    }

    throw new Error(
      `All LLM providers failed for ${outputType}. No deterministic fallback available.`,
    );
  }

  private assertCapabilityEnabled(
    outputType: "classification" | "checklist" | "summary" | "handoff",
  ) {
    if (this.config.capabilities[outputType]) return;
    throw new Error(`LLM capability disabled at launch for ${outputType}`);
  }

  private mapFallbackReason(error: unknown): LLMFallbackReason {
    if (isLLMProviderError(error)) {
      if (error.code === "unsupported_capability") return "provider_error";
      return error.code;
    }
    if (error instanceof Error && error.message.includes("timed out")) {
      return "timeout";
    }
    return "provider_error";
  }

  private toCacheEntry<T>(
    result: LLMCallResult<T>,
  ): Omit<LLMCallResult<T>, "latencyMs" | "cacheHit" | "disclaimer"> {
    return {
      data: result.data,
      provider: result.provider,
      model: result.model,
      promptId: result.promptId,
      promptVersion: result.promptVersion,
      generatedAt: result.generatedAt,
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      totalTokens: result.totalTokens,
      tokensUsed: result.tokensUsed,
      fallbackUsed: result.fallbackUsed,
      fallbackReason: result.fallbackReason,
      providerState: result.providerState,
      outcome: result.outcome,
    };
  }

  private withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`LLM call timed out after ${timeoutMs}ms`)),
        timeoutMs,
      );
      promise
        .then((result) => {
          clearTimeout(timer);
          resolve(result);
        })
        .catch((err) => {
          clearTimeout(timer);
          reject(err);
        });
    });
  }

  private log(entry: CallLog): void {
    // Structured log for observability — consumed by Fastify logger in production
    const logData = { module: "llm", ...entry, timestamp: new Date().toISOString() };
    if (typeof process !== "undefined" && process.env.NODE_ENV !== "test") {
      console.log(JSON.stringify(logData));
    }
  }

  private buildDisabledChecklistResult(category: ComplaintCategory): LLMCallResult<ChecklistResult> {
    return {
      data: { complaintCategory: category, sections: [] },
      provider: "deterministic",
      model: "disabled-checklist-augmentation",
      promptId: "checklist-augmentation-disabled",
      promptVersion: 1,
      generatedAt: new Date().toISOString(),
      latencyMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      tokensUsed: 0,
      fallbackUsed: true,
      fallbackReason: "deterministic_only",
      providerState: "disabled",
      cacheHit: false,
      outcome: "disabled",
      disclaimer: DISCLAIMER,
    };
  }

  private buildDisabledSummaryResult(): LLMCallResult<SummaryResult> {
    return {
      data: {
        summary: "",
        keyFindings: [],
        urgencyLevel: "LOW",
        clinicalSynthesis: null,
        communication: null,
      },
      provider: "deterministic",
      model: "disabled-summary-synthesis",
      promptId: "summary-synthesis-disabled",
      promptVersion: 1,
      generatedAt: new Date().toISOString(),
      latencyMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      tokensUsed: 0,
      fallbackUsed: true,
      fallbackReason: "deterministic_only",
      providerState: "disabled",
      cacheHit: false,
      outcome: "disabled",
      disclaimer: DISCLAIMER,
    };
  }
}
