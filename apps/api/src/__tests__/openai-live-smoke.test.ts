import { beforeAll, describe, expect, it } from "vitest";
import { loadLLMConfig } from "../modules/llm/config/llm.config.js";
import { LLMService } from "../modules/llm/services/llm.service.js";
import { SafetyService } from "../modules/llm/services/safety.service.js";
import { FallbackService } from "../modules/llm/services/fallback.service.js";
import type { ChecklistAugmentationInput, SummaryInput } from "../modules/llm/types/llm.types.js";

const LIVE_SMOKE_ENABLED =
  process.env.OPENAI_SMOKE === "true" && !!process.env.OPENAI_API_KEY;

describe.skipIf(!LIVE_SMOKE_ENABLED)("OpenAI live smoke", () => {
  let service: LLMService;

  beforeAll(() => {
    const config = loadLLMConfig();
    if (config.activeProvider !== "openai") {
      throw new Error("OPENAI_SMOKE=true requires LLM_ADAPTER=openai.");
    }
    config.primaryTimeoutMs = 20_000;
    config.secondaryTimeoutMs = 20_000;
    config.hardWallMs = 25_000;

    service = new LLMService(
      config,
      new SafetyService(),
      new FallbackService(config.circuitBreaker),
    );
  });

  it(
    "returns launch-safe checklist augmentation from OpenAI",
    async () => {
      const result = await service.generateChecklist(buildChecklistInput(), "smoke-facility", {
        cache: false,
        timeoutMs: 20_000,
      });

      expect(result.provider).toBe("openai");
      expect(result.promptId).toBe("generate-checklist");
      expect(result.fallbackUsed).toBe(false);
      expect(result.providerState).toBe("available");
      expect(result.outcome).toBe("success");
      expect(result.generatedAt).toBeTruthy();
      expect(result.totalTokens).toBeGreaterThan(0);
      expect(result.data.complaintCategory).toBe("FALL");
      expect(result.data.sections.length).toBeGreaterThan(0);
      for (const section of result.data.sections) {
        expect(section.questions.length).toBeGreaterThan(0);
        for (const question of section.questions) {
          expect(question.required).toBe(false);
        }
      }
    },
    30_000,
  );

  it(
    "returns clinical synthesis and communication drafts from OpenAI",
    async () => {
      const result = await service.generateSummary(buildSummaryInput(), "smoke-facility");

      expect(result.provider).toBe("openai");
      expect(result.promptId).toBe("generate-summary");
      expect(result.fallbackUsed).toBe(false);
      expect(result.providerState).toBe("available");
      expect(result.outcome).toBe("success");
      expect(result.generatedAt).toBeTruthy();
      expect(result.totalTokens).toBeGreaterThan(0);
      expect(result.data.clinicalSynthesis?.keyFindings?.length ?? 0).toBeGreaterThan(0);
      expect(result.data.clinicalSynthesis?.urgencyRationale?.length ?? 0).toBeGreaterThan(0);
      expect(result.data.clinicalSynthesis?.conciseNarrative?.length ?? 0).toBeGreaterThan(0);
      expect(result.data.communication?.sbar?.situation?.length ?? 0).toBeGreaterThan(0);
      expect(result.data.communication?.sbar?.background?.length ?? 0).toBeGreaterThan(0);
      expect(result.data.communication?.sbar?.assessment?.length ?? 0).toBeGreaterThan(0);
      expect(result.data.communication?.messageDraft?.opening?.length ?? 0).toBeGreaterThan(0);
      expect(result.data.communication?.messageDraft?.clinicalUpdate?.length ?? 0).toBeGreaterThan(0);
      expect(result.data.communication?.chartNoteDraft?.subjective?.length ?? 0).toBeGreaterThan(0);
      expect(result.data.communication?.chartNoteDraft?.objective?.length ?? 0).toBeGreaterThan(0);
      expect(result.data.communication?.chartNoteDraft?.assessment?.length ?? 0).toBeGreaterThan(0);
    },
    30_000,
  );

  it(
    "returns direct handoff output from OpenAI",
    async () => {
      const result = await service.generateHandoff(
        "Resident had an unwitnessed fall and now reports left hip pain with inability to bear weight.",
        "smoke-facility",
        { timeoutMs: 20_000, allowMockFallback: false },
      );

      expect(result.provider).toBe("openai");
      expect(result.promptId).toBe("generate-handoff");
      expect(result.fallbackUsed).toBe(false);
      expect(result.providerState).toBe("available");
      expect(result.outcome).toBe("success");
      expect(result.generatedAt).toBeTruthy();
      expect(result.totalTokens).toBeGreaterThan(0);
      expect(result.data.situation.length).toBeGreaterThan(0);
      expect(result.data.background.length).toBeGreaterThan(0);
      expect(result.data.assessment.length).toBeGreaterThan(0);
      expect(result.data.recommendation.length).toBeGreaterThan(0);
    },
    30_000,
  );
});

function buildChecklistInput(): ChecklistAugmentationInput {
  return {
    chiefComplaint: "Unwitnessed fall with left hip pain",
    category: "FALL",
    mode: "RAPID",
    priority: "URGENT",
    patient: {
      ageBand: "85+",
      codeStatus: "Full Code",
      allergiesSummary: "NKDA",
    },
    guardrails: {
      status: "READY_WITH_WARNINGS",
      blockers: [],
      warnings: [
        {
          code: "MISSING_OPTIONAL_CONTEXT",
          message: "Baseline mobility is helpful for provider outreach.",
        },
      ],
    },
    recentSessions: [
      {
        occurredAt: "2026-04-19T15:20:00.000Z",
        complaint: "Near fall yesterday evening",
        category: "FALL",
        priority: "ROUTINE",
        status: "COMPLETED",
      },
    ],
  };
}

function buildSummaryInput(): SummaryInput {
  return {
    complaint: "Unwitnessed fall with left hip pain",
    mode: "RAPID",
    priority: "URGENT",
    patient: {
      ageBand: "85+",
      codeStatus: "Full Code",
      allergiesSummary: "NKDA",
    },
    vitals: [
      { label: "Blood pressure", value: "132/78" },
      { label: "Heart rate", value: "94" },
      { label: "SpO2", value: "95% on room air" },
    ],
    answeredResponses: [
      { label: "Head strike", section: "Assessment", value: "No" },
      { label: "Pain location", section: "Assessment", value: "Left hip" },
      { label: "Weight bearing", section: "Assessment", value: "Unable without assistance" },
    ],
    urgencySupportFacts: [
      "Prep mode: RAPID",
      "Call priority: URGENT",
      "Latest bedside context: Left hip pain after an unwitnessed fall.",
    ],
    missingCriticalData: [],
    warnings: ["Baseline mobility not documented"],
    clinicianRecommendation: "Request provider guidance on imaging or transfer precautions.",
  };
}
