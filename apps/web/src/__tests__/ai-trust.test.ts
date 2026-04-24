import { describe, expect, it } from "vitest";
import { getChecklistTrustState, getSummaryTrustState } from "@/lib/ai-trust";
import type { ChecklistRuntimeMetadata, SummaryProvenance } from "@careprep/shared";

function buildChecklistRuntime(
  overrides: Partial<ChecklistRuntimeMetadata> = {},
): ChecklistRuntimeMetadata {
  return {
    artifactType: "checklist_augmentation",
    aiSuggestionsPresent: false,
    aiSuggestionCount: 0,
    outcome: "disabled",
    fallbackUsed: true,
    fallbackReason: "deterministic_only",
    provider: "deterministic",
    model: "mock-standard-questions",
    promptId: null,
    promptVersion: null,
    generatedAt: null,
    latencyMs: 0,
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    providerState: "disabled",
    cacheHit: false,
    ...overrides,
  };
}

function buildSummaryProvenance(
  overrides: Partial<SummaryProvenance> = {},
): SummaryProvenance {
  return {
    artifactType: "clinical_synthesis",
    version: 1,
    generatedAt: "2026-04-21T18:00:00.000Z",
    updatedAt: "2026-04-21T18:00:00.000Z",
    provider: "openai",
    model: "gpt-4.1-mini",
    promptId: "generate-summary",
    promptVersion: 1,
    providerState: "available",
    latencyMs: 250,
    promptTokens: 100,
    completionTokens: 160,
    totalTokens: 260,
    cacheHit: false,
    outcome: "success",
    fallbackUsed: false,
    fallbackReason: null,
    artifactStates: {
      clinicalSynthesis: { artifactType: "clinical_synthesis", state: "generated", source: "ai_generated", outcome: "success", fallbackUsed: false, fallbackReason: null },
      sbar: { artifactType: "sbar", state: "generated", source: "ai_generated", outcome: "success", fallbackUsed: false, fallbackReason: null },
      messageDraft: { artifactType: "message_draft", state: "generated", source: "ai_generated", outcome: "success", fallbackUsed: false, fallbackReason: null },
      chartNoteDraft: { artifactType: "chart_note_draft", state: "generated", source: "ai_generated", outcome: "success", fallbackUsed: false, fallbackReason: null },
    },
    ...overrides,
  };
}

describe("AI trust state helpers", () => {
  it("returns checklist disabled messaging for deterministic-only mode", () => {
    const trust = getChecklistTrustState(buildChecklistRuntime());

    expect(trust?.title).toBe("Using standard questions");
    expect(trust?.tone).toBe("disabled");
  });

  it("returns checklist fallback messaging when augmentation fails", () => {
    const trust = getChecklistTrustState(
      buildChecklistRuntime({
        outcome: "fallback",
        fallbackUsed: true,
        fallbackReason: "provider_error",
        providerState: "unavailable",
      }),
    );

    expect(trust?.title).toContain("AI suggestions unavailable");
    expect(trust?.tone).toBe("fallback");
  });

  it("returns summary healthy messaging when synthesis succeeds", () => {
    const trust = getSummaryTrustState(buildSummaryProvenance());

    expect(trust.title).toBe("AI-assisted provider briefing");
    expect(trust.tone).toBe("healthy");
  });

  it("returns summary disabled messaging for AI-off mode", () => {
    const trust = getSummaryTrustState(
      buildSummaryProvenance({
        provider: "deterministic",
        model: "disabled-summary-synthesis",
        providerState: "disabled",
        outcome: "disabled",
        fallbackUsed: true,
        fallbackReason: "deterministic_only",
      }),
    );

    expect(trust.title).toBe("Using standard provider drafting");
    expect(trust.tone).toBe("disabled");
  });

  it("returns summary blocked messaging before generation can proceed", () => {
    const trust = getSummaryTrustState(
      buildSummaryProvenance({
        provider: null,
        model: null,
        generatedAt: null,
        promptId: null,
        promptVersion: null,
        providerState: null,
        latencyMs: null,
        promptTokens: null,
        completionTokens: null,
        totalTokens: null,
        outcome: "blocked",
        fallbackUsed: false,
        fallbackReason: null,
      }),
    );

    expect(trust.title).toBe("Summary waiting on required data");
    expect(trust.tone).toBe("disabled");
  });
});
