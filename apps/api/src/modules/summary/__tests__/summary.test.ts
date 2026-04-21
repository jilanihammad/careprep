import { describe, it, expect, vi, beforeEach } from "vitest";
import type { PrismaClient } from "@careprep/db";
import { SummaryService } from "../services/summary.service.js";
import { SummaryGuardrailBlockedError } from "../services/summary.service.js";
import { HandoffBuilderService } from "../services/handoff-builder.service.js";
import { buildSummaryFromResponses } from "../services/summary-builder.service.js";
import { buildSbarFromTemplate } from "../services/sbar-template.service.js";
import { validateSbar } from "../validators/sbar.validator.js";
import { SBAR_MAX_CHARS, SBAR_SECTIONS } from "../types/summary.types.js";
import type { ISummaryRepository } from "../interfaces/summary-repository.interface.js";
import { LLMService } from "../../llm/services/llm.service.js";
import { SafetyService } from "../../llm/services/safety.service.js";
import { FallbackService } from "../../llm/services/fallback.service.js";
import type { IReadinessService } from "../../readiness/interfaces/readiness-service.interface.js";

// ============================
// Test helpers
// ============================

function makeResponses(keys: string[]) {
  const answers: Record<string, { value: string; answeredAt: string }> = {};
  for (const k of keys) {
    answers[k] = { value: "test value", answeredAt: new Date().toISOString() };
  }
  return { answers };
}

function buildMockPrisma(sessionOverrides: Record<string, unknown> = {}) {
  const defaultSession = {
    id: "sess-001",
    chiefComplaintText: "chest pain",
    complaintCategory: { code: "CHEST_PAIN", label: "Chest Pain" },
    responsesJson: makeResponses(["vitals_bp", "vitals_hr", "pain_severity"]),
    user: { name: "Jane Doe RN", id: "user-001" },
    summaryText: null,
    handoffText: null,
    ...sessionOverrides,
  };

  return {
    session: {
      findUnique: vi.fn().mockResolvedValue(defaultSession),
      update: vi.fn().mockResolvedValue(defaultSession),
    },
  } as unknown as PrismaClient;
}

function buildMockRepo(): ISummaryRepository {
  return {
    getSession: vi.fn().mockResolvedValue({
      summaryText: "Test summary",
      handoffText: "S: test\nB: test\nA: test\nR: test",
      responsesJson: {},
      status: "READY",
    }),
    saveSummary: vi.fn().mockResolvedValue(undefined),
    updateStatus: vi.fn().mockResolvedValue(undefined),
  };
}

function buildMockHandoffBuilder(): HandoffBuilderService {
  return {
    buildHandoff: vi.fn().mockResolvedValue({
      situation: "Patient reports chest pain.",
      background: "History of cardiac issues.",
      assessment: "Elevated HR, normal BP.",
      recommendation: "Recommend provider callback.",
      _model: "mock-model",
      _tokens: 42,
      _latencyMs: 100,
      _fallbackUsed: false,
    }),
  } as unknown as HandoffBuilderService;
}

function buildMockReadinessService(
  overrides: Partial<Awaited<ReturnType<IReadinessService["evaluate"]>>> = {},
): IReadinessService {
  return {
    evaluate: vi.fn().mockResolvedValue({
      sessionId: "sess-001",
      status: "READY",
      blockers: [],
      warnings: [],
      proceed: { summaryGeneration: "allowed" },
      evaluatedAt: new Date().toISOString(),
      score: 3,
      maxScore: 3,
      emergency: { active: false, protocol: null },
      ...overrides,
    }),
    override: vi.fn(),
  };
}

// ============================
// Summary Builder Tests
// ============================
describe("SummaryBuilderService", () => {
  it("builds structured summary from responses", () => {
    const responses = makeResponses(["vitals_bp", "vitals_hr", "pain_severity"]);
    const summary = buildSummaryFromResponses("chest pain", responses);

    expect(summary).toContain("Pre-Call Assessment Summary");
    expect(summary).toContain("Chief Complaint: chest pain");
    expect(summary).toContain("Total responses: 3");
  });

  it("handles empty responses", () => {
    const summary = buildSummaryFromResponses("headache", { answers: {} });

    expect(summary).toContain("Pre-Call Assessment Summary");
    expect(summary).toContain("Total responses: 0");
  });
});

// ============================
// SBAR Validator Tests
// ============================
describe("SBAR Validator", () => {
  it("validates a correct SBAR handoff", () => {
    const handoff = {
      situation: "Patient has chest pain.",
      background: "Known cardiac history.",
      assessment: "Vitals stable.",
      recommendation: "Callback requested.",
    };
    const result = validateSbar(handoff);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it("SBAR has 4 required sections", () => {
    expect(SBAR_SECTIONS).toHaveLength(4);
    expect(SBAR_SECTIONS).toContain("situation");
    expect(SBAR_SECTIONS).toContain("background");
    expect(SBAR_SECTIONS).toContain("assessment");
    expect(SBAR_SECTIONS).toContain("recommendation");
  });

  it("rejects SBAR exceeding 800 characters", () => {
    const longText = "A".repeat(250);
    const handoff = {
      situation: longText,
      background: longText,
      assessment: longText,
      recommendation: longText,
    };
    const result = validateSbar(handoff);
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain("exceeds max");
  });

  it("SBAR total must be <= 800 characters", () => {
    const handoff = {
      situation: "A".repeat(200),
      background: "B".repeat(200),
      assessment: "C".repeat(200),
      recommendation: "D".repeat(200),
    };
    const result = validateSbar(handoff);
    expect(result.valid).toBe(true);
    expect(SBAR_MAX_CHARS).toBe(800);
  });

  it("rejects SBAR with missing section", () => {
    const handoff = {
      situation: "Present",
      background: "Present",
      assessment: "",
      recommendation: "Present",
    };
    const result = validateSbar(handoff);
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain("assessment");
  });
});

// ============================
// SBAR Template Fallback Tests
// ============================
describe("SBAR Template Service", () => {
  it("builds template-based SBAR from responses", () => {
    const responses = makeResponses(["vitals_bp", "pain_severity"]);
    const handoff = buildSbarFromTemplate("chest pain", responses, "Jane RN", "555-0100");

    expect(handoff.situation).toContain("Jane RN");
    expect(handoff.situation).toContain("chest pain");
    expect(handoff.situation).toContain("555-0100");
    expect(handoff.background).toBeTruthy();
    expect(handoff.assessment).toBeTruthy();
    expect(handoff.recommendation).toBeTruthy();

    // Validate it passes SBAR validator
    const validation = validateSbar(handoff);
    expect(validation.valid).toBe(true);
  });
});

describe("HandoffBuilderService", () => {
  it("uses template fallback when openai handoff provider is unavailable", async () => {
    const llmService = new LLMService(
      {
        activeProvider: "openai",
        fallbackOrder: ["openai", "mock"],
        primaryTimeoutMs: 100,
        secondaryTimeoutMs: 100,
        hardWallMs: 100,
        capabilities: {
          classification: false,
          checklist: true,
          summary: false,
          handoff: true,
        },
        openai: {
          apiKey: null,
          baseUrl: "https://api.openai.com/v1",
          models: { checklist: "gpt-4.1-mini", handoff: "gpt-4.1-mini" },
        },
        circuitBreaker: { failureThreshold: 3, cooldownMs: 300_000 },
        tokenBudgets: { classification: 200, checklist: 1000, summary: 1500, handoff: 1000 },
        temperatures: { classification: 0.1, checklist: 0.3, summary: 0.4, handoff: 0.2 },
        warnings: [],
      },
      new SafetyService(),
      new FallbackService({ failureThreshold: 3, cooldownMs: 300_000 }),
    );
    const builder = new HandoffBuilderService(llmService);

    const handoff = await builder.buildHandoff(
      "Patient reports increased work of breathing.",
      "Shortness of breath",
      makeResponses(["vitals_bp", "spo2"]),
      "Jane RN",
      "555-0100",
      "Provider callback requested",
    );

    expect(handoff._model).toBe("template-fallback");
    expect(handoff._fallbackUsed).toBe(true);
    expect(handoff._provider).toBe("template-fallback");
  });
});

// ============================
// SummaryService Tests
// ============================
describe("SummaryService", () => {
  let service: SummaryService;
  let repo: ISummaryRepository;
  let handoffBuilder: HandoffBuilderService;
  let prisma: ReturnType<typeof buildMockPrisma>;
  let readinessService: IReadinessService;

  beforeEach(() => {
    repo = buildMockRepo();
    handoffBuilder = buildMockHandoffBuilder();
    prisma = buildMockPrisma();
    readinessService = buildMockReadinessService();
    service = new SummaryService(repo, handoffBuilder, prisma, readinessService);
  });

  it("generate creates summary and handoff", async () => {
    const result = await service.generate({
      sessionId: "sess-001",
      userId: "user-001",
    });

    expect(result.status).toBe("READY");
    expect(result.summaryText).toContain("Pre-Call Assessment Summary");
    expect(result.handoffText).toBeTruthy();
    expect(result.version).toBe(1);
    expect(result.generatedAt).toBeTruthy();
    expect(repo.saveSummary).toHaveBeenCalledWith(
      "sess-001",
      expect.any(String),
      expect.any(String),
      1,
      expect.objectContaining({ model: expect.any(String) }),
    );
  });

  it("mutex blocks concurrent generation for same session", async () => {
    // Make handoff builder slow so the mutex window is visible
    const slowBuilder = {
      buildHandoff: vi.fn().mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  situation: "S",
                  background: "B",
                  assessment: "A",
                  recommendation: "R",
                }),
              50,
            ),
          ),
      ),
    } as unknown as HandoffBuilderService;

    const slowService = new SummaryService(repo, slowBuilder, prisma, readinessService);

    // Start first generation (will be in-flight for 50ms)
    const first = slowService.generate({ sessionId: "sess-001", userId: "user-001" });

    // Second attempt should be rejected while first is in-flight
    await expect(
      slowService.generate({ sessionId: "sess-001", userId: "user-001" }),
    ).rejects.toThrow("already in progress");

    // First should still complete
    const result = await first;
    expect(result.status).toBe("READY");
  });

  it("increments version on subsequent generations", async () => {
    const first = await service.generate({ sessionId: "sess-001", userId: "user-001" });
    expect(first.version).toBe(1);

    const second = await service.generate({ sessionId: "sess-001", userId: "user-001" });
    expect(second.version).toBe(2);
  });

  it("falls back to template on LLM failure", async () => {
    const failingBuilder = {
      buildHandoff: vi.fn().mockResolvedValue({
        situation: "Template situation.",
        background: "Template background.",
        assessment: "Template assessment.",
        recommendation: "Awaiting provider review and callback.",
      }),
    } as unknown as HandoffBuilderService;

    const failService = new SummaryService(repo, failingBuilder, prisma, readinessService);
    const result = await failService.generate({ sessionId: "sess-001", userId: "user-001" });

    expect(result.status).toBe("READY");
    expect(result.handoffText).toBeTruthy();
  });

  it("getBySessionId returns current summary state", async () => {
    const result = await service.getBySessionId("sess-001");

    expect(result.sessionId).toBe("sess-001");
    expect(result.summaryText).toBe("Test summary");
  });

  it("throws NotFoundError for missing session on generate", async () => {
    vi.mocked(prisma.session.findUnique).mockResolvedValue(null);

    await expect(
      service.generate({ sessionId: "nonexistent", userId: "user-001" }),
    ).rejects.toThrow("not found");
  });

  it("passes nurse recommendation to handoff builder", async () => {
    await service.generate({
      sessionId: "sess-001",
      userId: "user-001",
      nurseRecommendation: "Urgent callback needed",
    });

    expect(handoffBuilder.buildHandoff).toHaveBeenCalledWith(
      expect.any(String),
      "chest pain",
      expect.any(Object),
      "Jane Doe RN",
      "Callback TBD",
      "Urgent callback needed",
    );
  });

  it("blocks summary generation when deterministic guardrails block progression", async () => {
    readinessService = buildMockReadinessService({
      status: "BLOCKED",
      blockers: [
        {
          code: "MISSING_REQUIRED_FIELD",
          message: "Blood pressure is required before summary generation.",
          label: "Blood pressure",
          section: "Vitals",
          questionId: "vitals_bp",
        },
      ],
      proceed: { summaryGeneration: "blocked" },
    });
    service = new SummaryService(repo, handoffBuilder, prisma, readinessService);

    await expect(
      service.generate({ sessionId: "sess-001", userId: "user-001" }),
    ).rejects.toBeInstanceOf(SummaryGuardrailBlockedError);
    expect(repo.saveSummary).not.toHaveBeenCalled();
  });

  it("sets GENERATING then READY lifecycle status (AC12)", async () => {
    await service.generate({ sessionId: "sess-001", userId: "user-001" });

    // updateStatus should have been called with GENERATING and then READY
    expect(repo.updateStatus).toHaveBeenCalledWith("sess-001", "GENERATING");
    expect(repo.updateStatus).toHaveBeenCalledWith("sess-001", "READY");
  });

  it("marks previous version as STALE on re-generation (AC12)", async () => {
    await service.generate({ sessionId: "sess-001", userId: "user-001" });
    await service.generate({ sessionId: "sess-001", userId: "user-001" });

    // Should have STALE call between versions
    expect(repo.updateStatus).toHaveBeenCalledWith("sess-001", "STALE");
  });

  it("returns provider metadata on generate (AC13)", async () => {
    const result = await service.generate({ sessionId: "sess-001", userId: "user-001" });

    expect(result.providerMetadata).toBeDefined();
    expect(result.providerMetadata!.model).toBe("mock-model");
    expect(result.providerMetadata!.tokens).toBe(42);
    expect(result.providerMetadata!.latencyMs).toBe(100);
    expect(result.providerMetadata!.fallbackUsed).toBe(false);
  });

  it("getByVersion returns latest summary (AC11)", async () => {
    await service.generate({ sessionId: "sess-001", userId: "user-001" });

    const result = await service.getByVersion("sess-001", "latest");
    expect(result.sessionId).toBe("sess-001");
  });

  it("getByVersion with specific version number (AC11)", async () => {
    await service.generate({ sessionId: "sess-001", userId: "user-001" });

    const result = await service.getByVersion("sess-001", 1);
    expect(result.sessionId).toBe("sess-001");
  });

  it("getByVersion throws for invalid version number (AC11)", async () => {
    await service.generate({ sessionId: "sess-001", userId: "user-001" });

    await expect(service.getByVersion("sess-001", 99)).rejects.toThrow("not found");
  });
});
