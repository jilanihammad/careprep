/** LLM orchestration — fallback chain, retry, cost tracking, observability. */
import type { ILLMAdapter } from "../interfaces/llm-adapter.interface.js";
import type {
  LLMCallResult,
  ClassificationResult,
  ChecklistResult,
  SummaryResult,
  HandoffResult,
  ComplaintCategory,
} from "../types/llm.types.js";
import { DISCLAIMER } from "../types/llm.types.js";
import type { SafetyService } from "./safety.service.js";
import type { FallbackService } from "./fallback.service.js";
import type { LLMConfig } from "../config/llm.config.js";
import { getFallbackChecklist } from "../fallback-checklists/index.js";
import { createAdapter } from "../adapters/adapter.factory.js";

type Outcome = "success" | "safety_block" | "error" | "timeout" | "fallback";
interface CallLog {
  provider: string;
  model: string;
  latencyMs: number;
  tokensUsed: number;
  outcome: Outcome;
  fallbackUsed: boolean;
  cacheHit: boolean;
}

export class LLMService {
  private readonly config: LLMConfig;
  private readonly safetyService: SafetyService;
  private readonly fallbackService: FallbackService;
  private readonly adapters: Map<string, ILLMAdapter>;

  constructor(config: LLMConfig, safetyService: SafetyService, fallbackService: FallbackService) {
    this.config = config;
    this.safetyService = safetyService;
    this.fallbackService = fallbackService;
    this.adapters = new Map();

    // Pre-create adapters for fallback chain
    for (const name of config.fallbackOrder) {
      this.adapters.set(name, createAdapter(name));
    }
  }

  async classifyComplaint(chiefComplaint: string): Promise<LLMCallResult<ClassificationResult>> {
    return this.executeWithFallback("classification", async (adapter, timeoutMs) => {
      const resp = await this.withTimeout(
        adapter.classifyComplaint(chiefComplaint, {
          maxTokens: this.config.tokenBudgets.classification,
          temperature: this.config.temperatures.classification,
          timeoutMs,
        }),
        timeoutMs,
      );
      return { data: resp.data, model: resp.model, tokensUsed: resp.tokensUsed };
    });
  }

  async generateChecklist(
    chiefComplaint: string,
    category: ComplaintCategory,
  ): Promise<LLMCallResult<ChecklistResult>> {
    return this.executeWithFallback(
      "checklist",
      async (adapter, timeoutMs) => {
        const resp = await this.withTimeout(
          adapter.generateChecklist(chiefComplaint, category, {
            maxTokens: this.config.tokenBudgets.checklist,
            temperature: this.config.temperatures.checklist,
            timeoutMs,
          }),
          timeoutMs,
        );
        return { data: resp.data, model: resp.model, tokensUsed: resp.tokensUsed };
      },
      category,
    );
  }

  async generateSummary(notes: string): Promise<LLMCallResult<SummaryResult>> {
    return this.executeWithFallback("summary", async (adapter, timeoutMs) => {
      const resp = await this.withTimeout(
        adapter.generateSummary(notes, {
          maxTokens: this.config.tokenBudgets.summary,
          temperature: this.config.temperatures.summary,
          timeoutMs,
        }),
        timeoutMs,
      );
      return { data: resp.data, model: resp.model, tokensUsed: resp.tokensUsed };
    });
  }

  async generateHandoff(notes: string): Promise<LLMCallResult<HandoffResult>> {
    return this.executeWithFallback("handoff", async (adapter, timeoutMs) => {
      const resp = await this.withTimeout(
        adapter.generateHandoff(notes, {
          maxTokens: this.config.tokenBudgets.handoff,
          temperature: this.config.temperatures.handoff,
          timeoutMs,
        }),
        timeoutMs,
      );
      return { data: resp.data, model: resp.model, tokensUsed: resp.tokensUsed };
    });
  }

  private async executeWithFallback<T>(
    outputType: string,
    callFn: (
      adapter: ILLMAdapter,
      timeoutMs: number,
    ) => Promise<{ data: T; model: string; tokensUsed: number }>,
    fallbackCategory?: ComplaintCategory,
  ): Promise<LLMCallResult<T>> {
    const wallStart = Date.now();
    const timeouts = [this.config.primaryTimeoutMs, this.config.secondaryTimeoutMs];
    let attemptIndex = 0;

    for (const providerName of this.config.fallbackOrder) {
      if (this.fallbackService.isOpen(providerName)) continue;

      const elapsed = Date.now() - wallStart;
      if (elapsed >= this.config.hardWallMs) break;

      const adapter = this.adapters.get(providerName);
      if (!adapter) continue;

      const timeoutMs = Math.min(
        timeouts[attemptIndex] ?? this.config.secondaryTimeoutMs,
        this.config.hardWallMs - elapsed,
      );
      attemptIndex++;
      const callStart = Date.now();

      try {
        const result = await callFn(adapter, timeoutMs);
        const latencyMs = Date.now() - callStart;

        // Safety filter
        const safety = this.safetyService.validate(outputType, result.data);
        if (!safety.passed) {
          this.log({
            provider: providerName,
            model: result.model,
            latencyMs,
            tokensUsed: result.tokensUsed,
            outcome: "safety_block",
            fallbackUsed: false,
            cacheHit: false,
          });
          continue;
        }

        this.fallbackService.recordSuccess(providerName);
        this.log({
          provider: providerName,
          model: result.model,
          latencyMs,
          tokensUsed: result.tokensUsed,
          outcome: "success",
          fallbackUsed: attemptIndex > 1,
          cacheHit: false,
        });

        return {
          data: result.data,
          provider: providerName,
          model: result.model,
          latencyMs,
          tokensUsed: result.tokensUsed,
          fallbackUsed: attemptIndex > 1,
          cacheHit: false,
          disclaimer: DISCLAIMER,
        };
      } catch {
        const latencyMs = Date.now() - callStart;
        this.fallbackService.recordFailure(providerName);
        this.log({
          provider: providerName,
          model: "unknown",
          latencyMs,
          tokensUsed: 0,
          outcome: "error",
          fallbackUsed: false,
          cacheHit: false,
        });
      }
    }

    // All providers failed — use deterministic fallback if available
    if (outputType === "checklist" && fallbackCategory) {
      const deterministicData = getFallbackChecklist(fallbackCategory) as unknown as T;
      return {
        data: deterministicData,
        provider: "deterministic",
        model: "fallback-v1",
        latencyMs: Date.now() - wallStart,
        tokensUsed: 0,
        fallbackUsed: true,
        cacheHit: false,
        disclaimer: DISCLAIMER,
      };
    }

    throw new Error(
      `All LLM providers failed for ${outputType}. No deterministic fallback available.`,
    );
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
}
