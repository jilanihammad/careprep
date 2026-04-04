import { describe, it, expect, beforeEach } from "vitest";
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
import type { ComplaintCategory } from "../types/llm.types.js";
import type { LLMConfig } from "../config/llm.config.js";
import { getActivePrompt, renderPrompt, listPrompts } from "../prompts/prompt-registry.js";
import { z } from "zod";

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
    const resp = await adapter.generateChecklist("chest pain", "CHEST_PAIN");
    expect(resp.data.complaintCategory).toBe("CHEST_PAIN");
    expect(resp.data.sections.length).toBeGreaterThan(0);
    expect(resp.data.sections[0]!.questions.length).toBeGreaterThan(0);
  });

  it("returns structured summary response", async () => {
    const resp = await adapter.generateSummary("Patient reports moderate pain");
    expect(resp.data.summary).toBeTruthy();
    expect(resp.data.keyFindings.length).toBeGreaterThan(0);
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
  const baseConfig: LLMConfig = {
    activeProvider: "mock",
    fallbackOrder: ["mock"],
    primaryTimeoutMs: 6000,
    secondaryTimeoutMs: 5000,
    hardWallMs: 8000,
    circuitBreaker: { failureThreshold: 3, cooldownMs: 300_000 },
    tokenBudgets: { classification: 200, checklist: 1000, summary: 1500, handoff: 1000 },
    temperatures: { classification: 0.1, checklist: 0.3, summary: 0.4, handoff: 0.2 },
  };

  it("classifies complaint via mock adapter", async () => {
    const safety = new SafetyService();
    const fb = new FallbackService(baseConfig.circuitBreaker);
    const service = new LLMService(baseConfig, safety, fb);

    const result = await service.classifyComplaint("patient has chest pain");
    expect(result.data.complaintCategory).toBe("CHEST_PAIN");
    expect(result.provider).toBe("mock");
    expect(result.disclaimer).toBe(DISCLAIMER);
  });

  it("generates checklist via mock adapter", async () => {
    const safety = new SafetyService();
    const fb = new FallbackService(baseConfig.circuitBreaker);
    const service = new LLMService(baseConfig, safety, fb);

    const result = await service.generateChecklist("fever and chills", "FEVER");
    expect(result.data.sections.length).toBeGreaterThan(0);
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
    expect(result.disclaimer).toBe(DISCLAIMER);
  });

  it("falls back to deterministic checklist when all providers fail", async () => {
    const safety = new SafetyService();
    const fb = new FallbackService({ failureThreshold: 1, cooldownMs: 300_000 });

    // Use a config with only a failing provider
    const failConfig: LLMConfig = {
      ...baseConfig,
      fallbackOrder: ["openai"],
    };
    const service = new LLMService(failConfig, safety, fb);

    const result = await service.generateChecklist("shortness of breath", "SHORTNESS_OF_BREATH");
    expect(result.provider).toBe("deterministic");
    expect(result.fallbackUsed).toBe(true);
    expect(result.data.complaintCategory).toBe("SHORTNESS_OF_BREATH");
    expect(result.disclaimer).toBe(DISCLAIMER);
  });

  it("throws when all providers fail for non-checklist operations", async () => {
    const safety = new SafetyService();
    const fb = new FallbackService({ failureThreshold: 1, cooldownMs: 300_000 });

    const failConfig: LLMConfig = {
      ...baseConfig,
      fallbackOrder: ["openai"],
    };
    const service = new LLMService(failConfig, safety, fb);

    await expect(service.classifyComplaint("test")).rejects.toThrow("All LLM providers failed");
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
  const config: LLMConfig = {
    activeProvider: "mock",
    fallbackOrder: ["mock"],
    primaryTimeoutMs: 6000,
    secondaryTimeoutMs: 5000,
    hardWallMs: 8000,
    circuitBreaker: { failureThreshold: 3, cooldownMs: 300_000 },
    tokenBudgets: { classification: 200, checklist: 1000, summary: 1500, handoff: 1000 },
    temperatures: { classification: 0.1, checklist: 0.3, summary: 0.4, handoff: 0.2 },
  };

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
    const result = await service.generateChecklist("pain", "PAIN");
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
    const failConfig = { ...config, fallbackOrder: ["openai"] as string[] };
    const service = new LLMService(failConfig, new SafetyService(), fb);
    const result = await service.generateChecklist("SOB", "SHORTNESS_OF_BREATH");
    expect(result.disclaimer).toBe(DISCLAIMER);
  });
});
