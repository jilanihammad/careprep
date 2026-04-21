/**
 * Handoff builder — generates SBAR handoff via LLM with template fallback.
 * LLM generates Situation, Background, Assessment; Recommendation is nurse-authored.
 * Falls back to template-only within 500ms on LLM failure.
 */

import type { LLMService } from "../../llm/services/llm.service.js";
import type { SbarHandoff } from "../types/summary.types.js";
import { validateSbar } from "../validators/sbar.validator.js";
import { buildSbarFromTemplate } from "./sbar-template.service.js";
import { SBAR_MAX_CHARS } from "../types/summary.types.js";

const FALLBACK_TIMEOUT_MS = 500;

interface ResponseAnswers {
  answers: Record<string, { value: unknown; answeredAt: string; skipped?: boolean }>;
}

export class HandoffBuilderService {
  constructor(private readonly llmService: LLMService) {}

  async buildHandoff(
    summaryText: string,
    chiefComplaint: string,
    responses: ResponseAnswers,
    nurseName: string,
    callbackNumber: string,
    nurseRecommendation?: string,
  ): Promise<SbarHandoff & { [key: string]: unknown }> {
    try {
      const handoff = await this.tryLlmHandoff(summaryText, nurseRecommendation);
      return handoff;
    } catch {
      // Fallback to template-only on any LLM failure
      const fallback = buildSbarFromTemplate(
        chiefComplaint,
        responses,
        nurseName,
        callbackNumber,
        nurseRecommendation,
      );
      return {
        ...fallback,
        _provider: "template-fallback",
        _model: "template-fallback",
        _promptId: "template-fallback",
        _promptVersion: 1,
        _tokens: 0,
        _promptTokens: 0,
        _completionTokens: 0,
        _latencyMs: 0,
        _fallbackUsed: true,
        _fallbackReason: "provider_error",
        _generatedAt: new Date().toISOString(),
        _providerState: "unavailable",
      };
    }
  }

  private async tryLlmHandoff(
    summaryText: string,
    nurseRecommendation?: string,
  ): Promise<SbarHandoff & { [key: string]: unknown }> {
    const result = await this.llmService.generateHandoff(summaryText, undefined, {
      timeoutMs: FALLBACK_TIMEOUT_MS,
      allowMockFallback: false,
    });

    // LLM generates S, B, A; R is nurse free text
    const handoff: SbarHandoff = {
      situation: truncateSection(result.data.situation, 200),
      background: truncateSection(result.data.background, 250),
      assessment: truncateSection(result.data.assessment, 200),
      recommendation: truncateSection(nurseRecommendation ?? result.data.recommendation, 150),
    };

    const validation = validateSbar(handoff);
    if (!validation.valid) {
      throw new Error(`SBAR validation failed: ${validation.errors.join(", ")}`);
    }

    // AC13 — Attach LLM provider metadata for upstream consumption
    return {
      ...handoff,
      _provider: result.provider,
      _model: result.model,
      _promptId: result.promptId,
      _promptVersion: result.promptVersion,
      _tokens: result.tokensUsed,
      _promptTokens: result.promptTokens,
      _completionTokens: result.completionTokens,
      _latencyMs: result.latencyMs,
      _fallbackUsed: result.fallbackUsed,
      _fallbackReason: result.fallbackReason,
      _generatedAt: result.generatedAt,
      _providerState: result.providerState,
    };
  }
}

function truncateSection(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max - 3) + "...";
}
// Re-export for testing
export { FALLBACK_TIMEOUT_MS, SBAR_MAX_CHARS };
