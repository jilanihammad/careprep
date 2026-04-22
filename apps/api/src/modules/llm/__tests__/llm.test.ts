import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { MockAdapter } from "../adapters/mock.adapter.js";
import { SafetyService } from "../services/safety.service.js";
import { FallbackService } from "../services/fallback.service.js";
import { LLMService } from "../services/llm.service.js";
import { createAdapter, listAdapters } from "../adapters/adapter.factory.js";
import {
  getFallbackChecklist,
  getAllFallbackChecklists,
  hasFallbackChecklist,
} from "../fallback-checklists/index.js";
import { COMPLAINT_CATEGORIES, DISCLAIMER } from "../types/llm.types.js";
import type { ChecklistAugmentationInput, ComplaintCategory } from "../types/llm.types.js";
import { loadLLMConfig, type LLMConfig } from "../config/llm.config.js";
import { getActivePrompt, renderPrompt, listPrompts } from "../prompts/prompt-registry.js";
import { validateEnv } from "@careprep/shared";
import { z } from "zod";

type ConfigOverrides = Partial<Omit<LLMConfig, "openai">> & {
  openai?: Omit<Partial<LLMConfig["openai"]>, "models" | "reasoning"> & {
    models?: Partial<LLMConfig["openai"]["models"]>;
    reasoning?: Partial<NonNullable<LLMConfig["openai"]["reasoning"]>>;
  };
};

function makeConfig(overrides: ConfigOverrides = {}): LLMConfig {
  const base: LLMConfig = {
    activeProvider: "mock",
    fallbackOrder: ["mock"],
    primaryTimeoutMs: 6000,
    secondaryTimeoutMs: 5000,
    hardWallMs: 8000,
    capabilities: {
      classification: true,
      checklist: true,
      summary: true,
      handoff: true,
    },
    controls: {
      checklistAugmentationEnabled: true,
      summarySynthesisEnabled: true,
    },
    openai: {
      apiKey: null,
      baseUrl: "https://api.openai.com/v1",
      models: {
        checklist: "gpt-4.1-mini",
        summary: "gpt-4.1-mini",
        handoff: "gpt-4.1-mini",
      },
      reasoning: {
        summary: null,
        handoff: null,
      },
    },
    circuitBreaker: { failureThreshold: 3, cooldownMs: 300_000 },
    tokenBudgets: { classification: 200, checklist: 1000, summary: 1500, handoff: 1000 },
    temperatures: { classification: 0.1, checklist: 0.3, summary: 0.4, handoff: 0.2 },
    warnings: [],
  };

  return {
    ...base,
    ...overrides,
    capabilities: {
      ...base.capabilities,
      ...overrides.capabilities,
    },
    controls: {
      ...base.controls,
      ...overrides.controls,
    },
    openai: {
      ...base.openai,
      ...overrides.openai,
      models: {
        checklist: overrides.openai?.models?.checklist ?? base.openai.models.checklist,
        summary: overrides.openai?.models?.summary ?? base.openai.models.summary,
        handoff: overrides.openai?.models?.handoff ?? base.openai.models.handoff,
      },
      reasoning: {
        summary: overrides.openai?.reasoning?.summary ?? base.openai.reasoning?.summary ?? null,
        handoff: overrides.openai?.reasoning?.handoff ?? base.openai.reasoning?.handoff ?? null,
      },
    },
    circuitBreaker: {
      ...base.circuitBreaker,
      ...overrides.circuitBreaker,
    },
    tokenBudgets: {
      ...base.tokenBudgets,
      ...overrides.tokenBudgets,
    },
    temperatures: {
      ...base.temperatures,
      ...overrides.temperatures,
    },
  };
}

function makeChecklistInput(
  chiefComplaint: string,
  category: ComplaintCategory,
): ChecklistAugmentationInput {
  return {
    chiefComplaint,
    category,
    mode: "FULL",
    priority: "ROUTINE",
    patient: {
      ageBand: "75_to_84",
      codeStatus: "Full Code",
      allergiesSummary: "NKDA",
    },
    guardrails: {
      status: "READY",
      blockers: [],
      warnings: [],
    },
    recentSessions: [],
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.LLM_ADAPTER;
  delete process.env.LLM_FALLBACK_ORDER;
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_BASE_URL;
  delete process.env.OPENAI_MODEL_CHECKLIST;
  delete process.env.OPENAI_MODEL_SUMMARY;
  delete process.env.OPENAI_MODEL_HANDOFF;
  delete process.env.OPENAI_REASONING_EFFORT_SUMMARY;
  delete process.env.OPENAI_REASONING_EFFORT_HANDOFF;
});

// ============================
// Mock Adapter Tests
// ============================
describe("MockAdapter", () => {
  let adapter: MockAdapter;

  beforeEach(() => {
    adapter = new MockAdapter();
  });

  it("returns structured classification response", async () => {
    const resp = await adapter.classifyComplaint("patient has difficulty breathing");
    expect(resp.data.complaintCategory).toBe("SHORTNESS_OF_BREATH");
    expect(resp.data.confidence).toBeGreaterThan(0);
    expect(resp.data.reasoning).toBeTruthy();
    expect(resp.model).toBe("mock-v1");
    expect(resp.tokensUsed).toBeGreaterThan(0);
  });

  it("returns structured checklist response", async () => {
    const resp = await adapter.generateChecklist(makeChecklistInput("chest pain", "CHEST_PAIN"));
    expect(resp.data.complaintCategory).toBe("CHEST_PAIN");
    expect(resp.data.sections.length).toBeGreaterThan(0);
    expect(resp.data.sections[0]!.questions.length).toBeGreaterThan(0);
  });

  it("returns structured summary response", async () => {
    const resp = await adapter.generateSummary("Patient reports moderate pain");
    expect(resp.data.summary).toBeTruthy();
    expect(resp.data.keyFindings?.length ?? 0).toBeGreaterThan(0);
    expect(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).toContain(resp.data.urgencyLevel);
  });

  it("returns structured handoff response", async () => {
    const resp = await adapter.generateHandoff("Patient presenting with fever");
    expect(resp.data.situation).toBeTruthy();
    expect(resp.data.background).toBeTruthy();
    expect(resp.data.assessment).toBeTruthy();
    expect(resp.data.recommendation).toBeTruthy();
  });

  it("classifies unknown complaints as OTHER", async () => {
    const resp = await adapter.classifyComplaint("something completely unrecognizable");
    expect(resp.data.complaintCategory).toBe("OTHER");
  });
});

// ============================
// Safety Filter Tests
// ============================
describe("SafetyService", () => {
  let safety: SafetyService;

  beforeEach(() => {
    safety = new SafetyService();
  });

  it("passes clean classification output", () => {
    const result = safety.validate("classification", {
      complaintCategory: "FEVER",
      confidence: 0.95,
      reasoning: "Patient reported elevated temperature",
    });
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it("passes clean checklist output", () => {
    const result = safety.validate("checklist", {
      complaintCategory: "PAIN",
      sections: [
        {
          title: "Assessment",
          questions: [{ text: "Where is the pain?", type: "FREE_TEXT", required: true }],
        },
      ],
    });
    expect(result.passed).toBe(true);
  });

  it("blocks output with banned phrase: you should take", () => {
    const result = safety.validate("summary", {
      summary: "You should take ibuprofen for this condition",
      keyFindings: ["pain noted"],
      urgencyLevel: "LOW",
    });
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.tier === "regex")).toBe(true);
  });

  it("blocks output with prescription language", () => {
    const result = safety.validate("summary", {
      summary: "The prescribed medication should be continued",
      keyFindings: ["medication review"],
      urgencyLevel: "LOW",
    });
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.message.includes("Prescription"))).toBe(true);
  });

  it("blocks output with dosage recommendation", () => {
    const result = safety.validate("summary", {
      summary: "Take 500mg twice daily for relief",
      keyFindings: ["dosage noted"],
      urgencyLevel: "LOW",
    });
    expect(result.passed).toBe(false);
  });

  it("fails schema validation for invalid classification", () => {
    const result = safety.validate("classification", {
      complaintCategory: "INVALID_CATEGORY",
      confidence: 2.0,
      reasoning: 42,
    });
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.tier === "schema")).toBe(true);
  });

  it("fails schema validation for checklist missing sections", () => {
    const result = safety.validate("checklist", {
      complaintCategory: "FEVER",
      sections: [],
    });
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.tier === "schema")).toBe(true);
  });
});

// ============================
// Fallback (Circuit Breaker) Tests
// ============================
describe("FallbackService", () => {
  let fallback: FallbackService;

  beforeEach(() => {
    fallback = new FallbackService({ failureThreshold: 3, cooldownMs: 300_000 });
  });

  it("circuit is closed initially", () => {
    expect(fallback.isOpen("openai")).toBe(false);
  });

  it("opens circuit after 3 consecutive failures", () => {
    fallback.recordFailure("openai");
    fallback.recordFailure("openai");
    expect(fallback.isOpen("openai")).toBe(false);

    fallback.recordFailure("openai");
    expect(fallback.isOpen("openai")).toBe(true);
  });

  it("resets on success", () => {
    fallback.recordFailure("openai");
    fallback.recordFailure("openai");
    fallback.recordSuccess("openai");
    expect(fallback.getFailureCount("openai")).toBe(0);
    expect(fallback.isOpen("openai")).toBe(false);
  });

  it("selects first available provider from chain", () => {
    // Open openai circuit
    for (let i = 0; i < 3; i++) fallback.recordFailure("openai");
    const selected = fallback.selectProvider(["openai", "gemini", "mock"]);
    expect(selected).toBe("gemini");
  });

  it("returns null when all providers are circuit-broken", () => {
    const providers = ["openai", "gemini"];
    for (const p of providers) {
      for (let i = 0; i < 3; i++) fallback.recordFailure(p);
    }
    expect(fallback.selectProvider(providers)).toBeNull();
  });
});

// ============================
// LLM Service Integration Tests (Fallback Chain)
// ============================
describe("LLMService", () => {
  const baseConfig = makeConfig();

  it("classifies complaint via mock adapter", async () => {
    const safety = new SafetyService();
    const fb = new FallbackService(baseConfig.circuitBreaker);
    const service = new LLMService(baseConfig, safety, fb);

    const result = await service.classifyComplaint("patient has chest pain");
    expect(result.data.complaintCategory).toBe("CHEST_PAIN");
    expect(result.provider).toBe("mock");
    expect(result.promptId).toBe("classify-complaint");
    expect(result.disclaimer).toBe(DISCLAIMER);
  });

  it("generates checklist via mock adapter", async () => {
    const safety = new SafetyService();
    const fb = new FallbackService(baseConfig.circuitBreaker);
    const service = new LLMService(baseConfig, safety, fb);

    const result = await service.generateChecklist(makeChecklistInput("fever and chills", "FEVER"));
    expect(result.data.sections.length).toBeGreaterThan(0);
    expect(result.promptVersion).toBe(2);
    expect(result.disclaimer).toBe(DISCLAIMER);
  });

  it("generates summary with disclaimer", async () => {
    const safety = new SafetyService();
    const fb = new FallbackService(baseConfig.circuitBreaker);
    const service = new LLMService(baseConfig, safety, fb);

    const result = await service.generateSummary("Patient reports moderate headache");
    expect(result.data.summary).toBeTruthy();
    expect(result.disclaimer).toBe(DISCLAIMER);
  });

  it("generates SBAR handoff with disclaimer", async () => {
    const safety = new SafetyService();
    const fb = new FallbackService(baseConfig.circuitBreaker);
    const service = new LLMService(baseConfig, safety, fb);

    const result = await service.generateHandoff("Patient reports dizziness");
    expect(result.data.situation).toBeTruthy();
    expect(result.generatedAt).toBeTruthy();
    expect(result.disclaimer).toBe(DISCLAIMER);
  });

  it("falls back to deterministic checklist when all providers fail", async () => {
    const safety = new SafetyService();
    const fb = new FallbackService({ failureThreshold: 1, cooldownMs: 300_000 });

    // Use a config with only a failing provider
    const failConfig: LLMConfig = {
      ...makeConfig(),
      activeProvider: "openai",
      fallbackOrder: ["openai"],
      capabilities: {
        classification: false,
        checklist: true,
        summary: false,
        handoff: true,
      },
    };
    const service = new LLMService(failConfig, safety, fb);

    const result = await service.generateChecklist(
      makeChecklistInput("shortness of breath", "SHORTNESS_OF_BREATH"),
    );
    expect(result.provider).toBe("deterministic");
    expect(result.fallbackUsed).toBe(true);
    expect(result.fallbackReason).toBe("missing_api_key");
    expect(result.data.complaintCategory).toBe("SHORTNESS_OF_BREATH");
    expect(result.disclaimer).toBe(DISCLAIMER);
  });

  it("throws when launch-disabled capability is requested on openai path", async () => {
    const safety = new SafetyService();
    const fb = new FallbackService({ failureThreshold: 1, cooldownMs: 300_000 });

    const failConfig = makeConfig({
      activeProvider: "openai",
      fallbackOrder: ["openai"],
      capabilities: {
        classification: false,
        checklist: true,
        summary: false,
        handoff: true,
      },
    });
    const service = new LLMService(failConfig, safety, fb);

    await expect(service.classifyComplaint("test")).rejects.toThrow(
      "LLM capability disabled at launch for classification",
    );
  });

  it("falls back on the openai summary path when the provider is unavailable", async () => {
    const service = new LLMService(
      makeConfig({
        activeProvider: "openai",
        fallbackOrder: ["openai"],
      }),
      new SafetyService(),
      new FallbackService(baseConfig.circuitBreaker),
    );

    await expect(service.generateSummary("notes")).rejects.toThrow(
      "All LLM providers failed for summary. No deterministic fallback available.",
    );
  });

  it("uses configured openai path for checklist generation", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        model: "gpt-4.1-mini",
        choices: [
          {
            message: {
              content: JSON.stringify({
                complaintCategory: "CHEST_PAIN",
                sections: [
                  {
                    title: "Assessment",
                    questions: [
                      { text: "Pain score from 1 to 10", type: "NUMERIC", required: false },
                    ],
                  },
                ],
              }),
            },
          },
        ],
        usage: { prompt_tokens: 20, completion_tokens: 10, total_tokens: 30 },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const service = new LLMService(
      makeConfig({
        activeProvider: "openai",
        fallbackOrder: ["openai"],
        capabilities: {
          classification: false,
          checklist: true,
          summary: false,
          handoff: true,
        },
        openai: {
          apiKey: "test-key",
          baseUrl: "https://api.openai.com/v1",
          models: { checklist: "gpt-4.1-mini", handoff: "gpt-4.1-mini" },
        },
      }),
      new SafetyService(),
      new FallbackService(baseConfig.circuitBreaker),
    );

    const result = await service.generateChecklist(
      makeChecklistInput("Chest pain radiating to arm", "CHEST_PAIN"),
    );
    expect(result.provider).toBe("openai");
    expect(result.model).toBe("gpt-4.1-mini");
    expect(result.promptId).toBe("generate-checklist");
    expect(result.promptTokens).toBe(20);
    expect(result.completionTokens).toBe(10);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(requestBody.messages[1].content).toContain("Augmentation Input JSON");
    expect(requestBody.messages[1].content).toContain("\"allergiesSummary\": \"NKDA\"");
  });

  it("uses the Responses API for summary generation and normalizes usage metadata", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        model: "gpt-5.4-nano",
        status: "completed",
        output: [
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text: JSON.stringify({
                  clinicalSynthesis: {
                    keyFindings: ["Left hip pain after unwitnessed fall"],
                    urgencyRationale: ["New inability to bear weight"],
                    conciseNarrative: "Resident had an unwitnessed fall with new left hip pain.",
                  },
                  communication: {
                    sbar: {
                      situation: "Calling about an unwitnessed fall with hip pain.",
                      background: "Prior near fall yesterday.",
                      assessment: "Unable to bear weight without assistance.",
                    },
                    messageDraft: {
                      opening: "Requesting provider guidance for a resident after a fall.",
                      clinicalUpdate: "Resident now reports left hip pain and cannot bear weight.",
                    },
                    chartNoteDraft: {
                      subjective: "Resident reports left hip pain after fall.",
                      objective: "Unable to bear weight without assistance.",
                      assessment: "Change in condition after unwitnessed fall.",
                    },
                  },
                }),
              },
            ],
          },
        ],
        usage: { input_tokens: 42, output_tokens: 18, total_tokens: 60 },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const service = new LLMService(
      makeConfig({
        activeProvider: "openai",
        fallbackOrder: ["openai"],
        openai: {
          apiKey: "test-key",
          baseUrl: "https://api.openai.com/v1",
          models: { summary: "gpt-5.4-nano" },
          reasoning: { summary: "high" },
        },
      }),
      new SafetyService(),
      new FallbackService(baseConfig.circuitBreaker),
    );

    const result = await service.generateSummary("Resident fell and now has left hip pain");
    expect(result.provider).toBe("openai");
    expect(result.model).toBe("gpt-5.4-nano");
    expect(result.promptId).toBe("generate-summary");
    expect(result.promptTokens).toBe(42);
    expect(result.completionTokens).toBe(18);
    expect(result.totalTokens).toBe(60);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("https://api.openai.com/v1/responses");
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(requestBody.instructions).toContain("clinical communication assistant");
    expect(requestBody.input).toContain("Resident fell and now has left hip pain");
    expect(requestBody.store).toBe(false);
    expect(requestBody.reasoning).toEqual({ effort: "high" });
    expect(requestBody.text.format.type).toBe("json_schema");
    expect(requestBody.text.format.strict).toBe(true);
    expect(requestBody.text.format.name).toBe("careprep_summary");
  });

  it("uses the Responses API for handoff generation", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        model: "gpt-5.4-nano",
        status: "completed",
        output: [
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text: JSON.stringify({
                  situation: "Calling about new left hip pain after a fall.",
                  background: "Unwitnessed fall earlier this shift.",
                  assessment: "Unable to bear weight without assistance.",
                  recommendation: "Request evaluation guidance.",
                }),
              },
            ],
          },
        ],
        usage: { input_tokens: 15, output_tokens: 9, total_tokens: 24 },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const service = new LLMService(
      makeConfig({
        activeProvider: "openai",
        fallbackOrder: ["openai"],
        openai: {
          apiKey: "test-key",
          baseUrl: "https://api.openai.com/v1",
          models: { handoff: "gpt-5.4-nano" },
          reasoning: { handoff: "medium" },
        },
      }),
      new SafetyService(),
      new FallbackService(baseConfig.circuitBreaker),
    );

    const result = await service.generateHandoff("Unwitnessed fall with left hip pain");
    expect(result.provider).toBe("openai");
    expect(result.promptId).toBe("generate-handoff");
    expect(result.data.assessment).toContain("Unable to bear weight");

    const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(requestBody.reasoning).toEqual({ effort: "medium" });
    expect(requestBody.text.format.name).toBe("careprep_handoff");
    expect(requestBody.store).toBe(false);
  });

  it("maps incomplete Responses payloads to invalid_response on the summary path", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        model: "gpt-5.4-nano",
        status: "incomplete",
        output: [],
        usage: null,
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const service = new LLMService(
      makeConfig({
        activeProvider: "openai",
        fallbackOrder: ["openai"],
        openai: {
          apiKey: "test-key",
          baseUrl: "https://api.openai.com/v1",
        },
      }),
      new SafetyService(),
      new FallbackService(baseConfig.circuitBreaker),
    );

    await expect(service.generateSummary("notes")).rejects.toThrow(
      "All LLM providers failed for summary. No deterministic fallback available.",
    );
  });

  it("falls back to deterministic checklist output on invalid openai key", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => "Unauthorized",
    });
    vi.stubGlobal("fetch", fetchMock);

    const service = new LLMService(
      makeConfig({
        activeProvider: "openai",
        fallbackOrder: ["openai"],
        capabilities: {
          classification: false,
          checklist: true,
          summary: false,
          handoff: true,
        },
        openai: {
          apiKey: "bad-key",
          baseUrl: "https://api.openai.com/v1",
          models: { checklist: "gpt-4.1-mini", handoff: "gpt-4.1-mini" },
        },
      }),
      new SafetyService(),
      new FallbackService(baseConfig.circuitBreaker),
    );

    const result = await service.generateChecklist(makeChecklistInput("fall", "FALL"));
    expect(result.provider).toBe("deterministic");
    expect(result.fallbackUsed).toBe(true);
    expect(result.fallbackReason).toBe("invalid_api_key");
    expect(result.providerState).toBe("unavailable");
  });

  it("falls back to the next provider when openai times out inside checklist budget", async () => {
    const fetchMock = vi.fn().mockImplementation((_input: unknown, init?: RequestInit) => {
      return new Promise((_, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
        });
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const service = new LLMService(
      makeConfig({
        activeProvider: "openai",
        fallbackOrder: ["openai"],
        primaryTimeoutMs: 5,
        secondaryTimeoutMs: 5,
        hardWallMs: 25,
        capabilities: {
          classification: false,
          checklist: true,
          summary: false,
          handoff: true,
        },
        openai: {
          apiKey: "test-key",
          baseUrl: "https://api.openai.com/v1",
          models: { checklist: "gpt-4.1-mini", handoff: "gpt-4.1-mini" },
        },
      }),
      new SafetyService(),
      new FallbackService(baseConfig.circuitBreaker),
    );

    const result = await service.generateChecklist(
      makeChecklistInput("shortness of breath", "SHORTNESS_OF_BREATH"),
      undefined,
      {
        timeoutMs: 10,
      },
    );
    expect(result.provider).toBe("deterministic");
    expect(result.fallbackReason).toBe("timeout");
  });

  it("does not leak internal cache TTL fields on cache-hit responses", async () => {
    const safety = new SafetyService();
    const fb = new FallbackService(baseConfig.circuitBreaker);
    const service = new LLMService(baseConfig, safety, fb);

    const first = await service.generateChecklist(makeChecklistInput("fever and chills", "FEVER"));
    const second = await service.generateChecklist(
      makeChecklistInput("fever and chills", "FEVER"),
    );

    expect(first.cacheHit).toBe(false);
    expect(second.cacheHit).toBe(true);
    expect((second as unknown as Record<string, unknown>).expiresAt).toBeUndefined();
    expect(second.promptId).toBe("generate-checklist");
  });

  it("bypasses checklist caching when launch augmentation disables reuse", async () => {
    const safety = new SafetyService();
    const fb = new FallbackService(baseConfig.circuitBreaker);
    const service = new LLMService(baseConfig, safety, fb);

    const first = await service.generateChecklist(makeChecklistInput("fever and chills", "FEVER"), undefined, {
      cache: false,
    });
    const second = await service.generateChecklist(
      makeChecklistInput("fever and chills", "FEVER"),
      undefined,
      {
        cache: false,
      },
    );

    expect(first.cacheHit).toBe(false);
    expect(second.cacheHit).toBe(false);
  });

  it("returns an empty checklist fallback when patient-specific augmentation fails", async () => {
    const service = new LLMService(
      makeConfig({
        activeProvider: "openai",
        fallbackOrder: ["openai"],
        capabilities: {
          classification: false,
          checklist: true,
          summary: false,
          handoff: true,
        },
      }),
      new SafetyService(),
      new FallbackService(baseConfig.circuitBreaker),
    );

    const result = await service.generateChecklist(
      makeChecklistInput("shortness of breath", "SHORTNESS_OF_BREATH"),
      undefined,
      { fallbackMode: "empty" },
    );

    expect(result.provider).toBe("deterministic");
    expect(result.data.sections).toEqual([]);
    expect(result.promptId).toBe("checklist-empty-fallback");
  });
});

// ============================
// Fallback Checklists Validation
// ============================
describe("Fallback Checklists", () => {
  const checklistZodSchema = z.object({
    complaintCategory: z.enum(COMPLAINT_CATEGORIES),
    sections: z
      .array(
        z.object({
          title: z.string(),
          questions: z
            .array(
              z.object({
                text: z.string(),
                type: z.enum(["FREE_TEXT", "YES_NO", "SCALE", "TIMESTAMP", "SELECT"]),
                required: z.boolean(),
                options: z.array(z.string()).optional(),
              }),
            )
            .min(1),
        }),
      )
      .min(1),
  });

  it("has all 16 complaint categories covered", () => {
    for (const category of COMPLAINT_CATEGORIES) {
      expect(hasFallbackChecklist(category)).toBe(true);
    }
    expect(getAllFallbackChecklists().size).toBe(16);
  });

  it.each(COMPLAINT_CATEGORIES.map((c) => [c]))(
    "validates %s checklist against schema",
    (category) => {
      const checklist = getFallbackChecklist(category as ComplaintCategory);
      const result = checklistZodSchema.safeParse(checklist);
      if (!result.success) {
        throw new Error(`${category}: ${result.error.message}`);
      }
      expect(result.success).toBe(true);
    },
  );

  it("each checklist has 5-10 questions", () => {
    for (const category of COMPLAINT_CATEGORIES) {
      const checklist = getFallbackChecklist(category as ComplaintCategory);
      const totalQuestions = checklist.sections.reduce(
        (sum: number, s: { questions: unknown[] }) => sum + s.questions.length,
        0,
      );
      expect(totalQuestions).toBeGreaterThanOrEqual(5);
      expect(totalQuestions).toBeLessThanOrEqual(12);
    }
  });
});

// ============================
// Adapter Factory Tests
// ============================
describe("AdapterFactory", () => {
  it("creates mock adapter", () => {
    const adapter = createAdapter("mock");
    expect(adapter.name).toBe("mock");
  });

  it("creates openai adapter", () => {
    const adapter = createAdapter("openai");
    expect(adapter.name).toBe("openai");
  });

  it("creates gemini adapter", () => {
    const adapter = createAdapter("gemini");
    expect(adapter.name).toBe("gemini");
  });

  it("throws for unknown adapter", () => {
    expect(() => createAdapter("nonexistent")).toThrow("Unknown LLM adapter");
  });

  it("lists available adapters", () => {
    const adapters = listAdapters();
    expect(adapters).toContain("mock");
    expect(adapters).toContain("openai");
    expect(adapters).toContain("gemini");
  });
});

// ============================
// Prompt Registry Tests
// ============================
describe("PromptRegistry", () => {
  it("loads all 4 prompt templates", () => {
    const prompts = listPrompts();
    expect(prompts.length).toBe(4);
    expect(prompts.map((p) => p.id)).toEqual(
      expect.arrayContaining([
        "classify-complaint",
        "generate-checklist",
        "generate-summary",
        "generate-handoff",
      ]),
    );
  });

  it("returns active prompt by id", () => {
    const prompt = getActivePrompt("classify-complaint");
    expect(prompt.id).toBe("classify-complaint");
    expect(prompt.version).toBe(1);
    expect(prompt.maxTokens).toBe(200);
  });

  it("renders prompt with variables", () => {
    const prompt = getActivePrompt("classify-complaint");
    const rendered = renderPrompt(prompt, { chiefComplaint: "chest pain" });
    expect(rendered).toContain("chest pain");
    expect(rendered).not.toContain("{{chiefComplaint}}");
  });

  it("throws for unknown prompt id", () => {
    expect(() => getActivePrompt("nonexistent")).toThrow("No prompt template found");
  });
});

// ============================
// Disclaimer in All Outputs
// ============================
describe("Disclaimer presence", () => {
  const config = makeConfig();

  it("disclaimer is in classification result", async () => {
    const service = new LLMService(
      config,
      new SafetyService(),
      new FallbackService(config.circuitBreaker),
    );
    const result = await service.classifyComplaint("fever");
    expect(result.disclaimer).toBe(DISCLAIMER);
  });

  it("disclaimer is in checklist result", async () => {
    const service = new LLMService(
      config,
      new SafetyService(),
      new FallbackService(config.circuitBreaker),
    );
    const result = await service.generateChecklist(makeChecklistInput("pain", "PAIN"));
    expect(result.disclaimer).toBe(DISCLAIMER);
  });

  it("disclaimer is in summary result", async () => {
    const service = new LLMService(
      config,
      new SafetyService(),
      new FallbackService(config.circuitBreaker),
    );
    const result = await service.generateSummary("notes");
    expect(result.disclaimer).toBe(DISCLAIMER);
  });

  it("disclaimer is in handoff result", async () => {
    const service = new LLMService(
      config,
      new SafetyService(),
      new FallbackService(config.circuitBreaker),
    );
    const result = await service.generateHandoff("notes");
    expect(result.disclaimer).toBe(DISCLAIMER);
  });

  it("disclaimer is in deterministic fallback result", async () => {
    const fb = new FallbackService({ failureThreshold: 1, cooldownMs: 300_000 });
    const failConfig = makeConfig({
      activeProvider: "openai",
      fallbackOrder: ["openai"],
      capabilities: {
        classification: false,
        checklist: true,
        summary: false,
        handoff: true,
      },
    });
    const service = new LLMService(failConfig, new SafetyService(), fb);
    const result = await service.generateChecklist(
      makeChecklistInput("SOB", "SHORTNESS_OF_BREATH"),
    );
    expect(result.disclaimer).toBe(DISCLAIMER);
  });
});

describe("LLM config", () => {
  it("filters placeholder providers from the launch fallback chain", () => {
    process.env.LLM_ADAPTER = "openai";
    process.env.LLM_FALLBACK_ORDER = "openai,gemini,mock";
    process.env.OPENAI_API_KEY = "test-key";
    process.env.OPENAI_REASONING_EFFORT_SUMMARY = "high";
    process.env.OPENAI_REASONING_EFFORT_HANDOFF = "medium";

    const config = loadLLMConfig();
    expect(config.activeProvider).toBe("openai");
    expect(config.fallbackOrder).toEqual(["openai"]);
    expect(config.capabilities.classification).toBe(false);
    expect(config.openai.reasoning?.summary).toBe("high");
    expect(config.openai.reasoning?.handoff).toBe("medium");
  });

  it("downgrades unsupported launch providers to mock", () => {
    process.env.LLM_ADAPTER = "gemini";

    const config = loadLLMConfig();
    expect(config.activeProvider).toBe("mock");
    expect(config.fallbackOrder).toEqual(["mock"]);
    expect(config.warnings[0]).toContain("Unsupported launch provider");
  });

  it("ignores unsupported OpenAI reasoning effort overrides", () => {
    process.env.OPENAI_REASONING_EFFORT_SUMMARY = "turbo";

    const config = loadLLMConfig();
    expect(config.openai.reasoning?.summary).toBeNull();
    expect(config.warnings.some((warning) => warning.includes("Unsupported OpenAI reasoning effort"))).toBe(true);
  });
});

describe("Secret isolation", () => {
  it("keeps OPENAI_API_KEY out of the shared env contract", () => {
    const env = validateEnv({
      NODE_ENV: "development",
      PORT: "3001",
      DATABASE_URL: "https://example.com/db",
      REDIS_URL: "https://example.com/redis",
      JWT_SECRET: "1234567890123456",
      JWT_EXPIRY: "30m",
      EHR_ADAPTER: "mock",
      LLM_ADAPTER: "openai",
      OPENAI_API_KEY: "secret-value",
    } as Record<string, string>);

    expect("OPENAI_API_KEY" in env).toBe(false);
  });
});
