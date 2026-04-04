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
        _model: "template-fallback",
        _tokens: 0,
        _latencyMs: 0,
        _fallbackUsed: true,
      };
    }
  }

  private async tryLlmHandoff(
    summaryText: string,
    nurseRecommendation?: string,
  ): Promise<SbarHandoff & { [key: string]: unknown }> {
    const result = await withTimeout(
      this.llmService.generateHandoff(summaryText),
      FALLBACK_TIMEOUT_MS,
    );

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
      _model: result.model,
      _tokens: result.tokensUsed,
      _latencyMs: result.latencyMs,
      _fallbackUsed: result.fallbackUsed,
    };
  }
}

function truncateSection(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max - 3) + "...";
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout after ${ms}ms`)), ms);
    promise
      .then((v) => {
        clearTimeout(timer);
        resolve(v);
      })
      .catch((e) => {
        clearTimeout(timer);
        reject(e);
      });
  });
}

// Re-export for testing
export { FALLBACK_TIMEOUT_MS, SBAR_MAX_CHARS };
