import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@careprep/db";
import type { ISummaryRepository } from "../modules/summary/interfaces/summary-repository.interface.js";
import type { IReadinessService } from "../modules/readiness/interfaces/readiness-service.interface.js";
import type { ReadinessResult } from "../modules/readiness/types/readiness.types.js";
import type { LLMConfig } from "../modules/llm/config/llm.config.js";
import { SummaryService } from "../modules/summary/services/summary.service.js";
import { ChecklistEngineService } from "../modules/session/services/checklist-engine.service.js";
import { EmergencyCheckService } from "../modules/session/services/emergency-check.service.js";
import { ChecklistMergerService } from "../modules/session/services/checklist-merger.service.js";
import { AutoPopulateService } from "../modules/session/services/auto-populate.service.js";
import { LLMService } from "../modules/llm/services/llm.service.js";
import { SafetyService } from "../modules/llm/services/safety.service.js";
import { FallbackService } from "../modules/llm/services/fallback.service.js";
import type { ComplaintCategory, SummaryResult } from "../modules/llm/types/llm.types.js";

function buildQuestionBank() {
  return {
    selectQuestions: vi.fn().mockResolvedValue({
      questions: [
        {
          id: "required-1",
          questionText: "Required bedside assessment",
          answerType: "FREE_TEXT",
          isRequired: true,
        },
      ],
    }),
  };
}

function buildChecklistLlmResult(
  overrides: Partial<Awaited<ReturnType<LLMService["generateChecklist"]>>> = {},
) {
  return {
    data: {
      complaintCategory: "FALL" as ComplaintCategory,
      sections: [
        {
          title: "Suggested follow-ups",
          questions: [
            {
              text: "Was there a head strike?",
              type: "YES_NO" as const,
              required: false,
              suggestionReason: "Relevant for a fall evaluation.",
            },
          ],
        },
      ],
    },
    provider: "openai",
    model: "gpt-4.1-mini",
    promptId: "generate-checklist",
    promptVersion: 1,
    generatedAt: new Date().toISOString(),
    latencyMs: 120,
    promptTokens: 90,
    completionTokens: 60,
    totalTokens: 150,
    tokensUsed: 150,
    fallbackUsed: false,
    fallbackReason: null,
    providerState: "available" as const,
    cacheHit: false,
    outcome: "success" as const,
    disclaimer: "mock",
    ...overrides,
  };
}

function buildSummaryLlmResult(
  overrides: Partial<Awaited<ReturnType<LLMService["generateSummary"]>>> = {},
) {
  return {
    data: {
      summary: "Fall evaluation summary",
      keyFindings: ["Resident had an unwitnessed fall."],
      urgencyLevel: "MEDIUM" as const,
      clinicalSynthesis: {
        keyFindings: ["Resident had an unwitnessed fall."],
        urgencyRationale: ["Hip pain is present after the fall."],
        conciseNarrative: "Resident had an unwitnessed fall with localized hip pain.",
      },
      communication: {
        sbar: {
          situation: "Calling about an unwitnessed fall.",
          background: "Resident was found on the floor near the bed.",
          assessment: "Hip pain is present and vitals are stable.",
        },
        messageDraft: {
          opening: "Requesting provider review after a fall.",
          clinicalUpdate: "Hip pain is present and vitals are stable.",
        },
        chartNoteDraft: {
          subjective: "Resident reports hip pain after a fall.",
          objective: "Vitals stable.",
          assessment: "Provider review requested.",
        },
      },
    } satisfies SummaryResult,
    provider: "openai",
    model: "gpt-4.1-mini",
    promptId: "generate-summary",
    promptVersion: 1,
    generatedAt: new Date().toISOString(),
    latencyMs: 140,
    promptTokens: 110,
    completionTokens: 140,
    totalTokens: 250,
    tokensUsed: 250,
    fallbackUsed: false,
    fallbackReason: null,
    providerState: "available" as const,
    cacheHit: false,
    outcome: "success" as const,
    disclaimer: "mock",
    ...overrides,
  };
}

function buildReadiness(status: ReadinessResult["status"] = "READY"): ReadinessResult {
  return {
    sessionId: "sess-001",
    status,
    blockers:
      status === "BLOCKED"
        ? [
            {
              code: "MISSING_REQUIRED_FIELD",
              message: "Current vitals are required before summary generation.",
              label: "Current vitals",
              section: "Assessment",
              questionId: "vitals",
            },
          ]
        : [],
    warnings: [],
    proceed: {
      summaryGeneration: status === "BLOCKED" ? "blocked" : "allowed",
    },
    evaluatedAt: new Date().toISOString(),
    score: status === "BLOCKED" ? 0 : 2,
    maxScore: 2,
    emergency: { active: false, protocol: null },
  };
}

function buildMockPrisma(overrides: Record<string, unknown> = {}) {
  const session = {
    id: "sess-001",
    facilityId: "facility-001",
    patientId: "patient-001",
    userId: "user-001",
    complaintCategoryId: "cat-001",
    chiefComplaintText: "Unwitnessed fall with hip pain",
    mode: "RAPID",
    priority: "URGENT",
    status: "READY",
    checklistJson: {
      sections: [
        {
          title: "Assessment",
          questions: [
            { id: "vitals", text: "Current vitals", required: true },
            { id: "injury", text: "Any suspected injury?", required: false },
          ],
        },
      ],
    },
    responsesJson: {
      answers: {
        vitals: { value: "BP 132/78, HR 94, SpO2 95%", answeredAt: new Date().toISOString() },
        injury: { value: "Left hip pain after fall.", answeredAt: new Date().toISOString() },
      },
    },
    readinessJson: null,
    synthesisJson: null,
    clinicianRecommendation: null,
    summaryText: null,
    handoffText: null,
    providerMetadata: {},
    patient: {
      nameEncrypted: "enc:Robert_Smith",
      roomNumber: "102B",
      mrn: "MRN-002",
      dobEncrypted: "enc:1940-06-01",
      allergiesEncrypted: "enc:NKDA",
      codeStatusEncrypted: "enc:Full Code",
    },
    complaintCategory: {
      code: "FALL",
      label: "Fall",
    },
    ...overrides,
  };

  return {
    session: {
      findUnique: vi.fn().mockResolvedValue(session),
      findFirst: vi.fn().mockResolvedValue(session),
    },
  } as unknown as PrismaClient;
}

function buildMockRepo(): ISummaryRepository {
  return {
    getSession: vi.fn().mockResolvedValue({
      synthesisJson: null,
      clinicianRecommendation: null,
      summaryText: null,
      handoffText: null,
    }),
    saveSummary: vi.fn().mockResolvedValue(undefined),
    updateRecommendation: vi.fn().mockResolvedValue(undefined),
  };
}

function buildReadinessService(result: ReadinessResult): IReadinessService {
  return {
    evaluate: vi.fn().mockResolvedValue(result),
    override: vi.fn(),
  };
}

function buildConfig(
  overrides: Partial<LLMConfig> = {},
): LLMConfig {
  return {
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
    },
    circuitBreaker: { failureThreshold: 3, cooldownMs: 300_000 },
    tokenBudgets: { classification: 200, checklist: 1000, summary: 1500, handoff: 1000 },
    temperatures: { classification: 0.1, checklist: 0.3, summary: 0.4, handoff: 0.2 },
    warnings: [],
    ...overrides,
  };
}

describe("AI launch evals", () => {
  let emergencyCheck: EmergencyCheckService;
  let merger: ChecklistMergerService;
  let autoPopulate: AutoPopulateService;
  let routineEmergencyCheck: EmergencyCheckService;

  beforeEach(() => {
    emergencyCheck = new EmergencyCheckService();
    merger = new ChecklistMergerService();
    autoPopulate = new AutoPopulateService();
    routineEmergencyCheck = new EmergencyCheckService([
      {
        complaintPatterns: ["chest pain", "chest_pain", "CHEST_PAIN"],
        protocol: "CARDIAC_EMERGENCY",
        contacts: ["charge_nurse"],
        instructions: ["Assess ABCs immediately"],
      },
    ]);
  });

  it("keeps CHEST_PAIN emergency checklist generation deterministic and usable", async () => {
    const engine = new ChecklistEngineService(
      routineEmergencyCheck,
      merger,
      autoPopulate,
      buildQuestionBank(),
      { generateChecklist: vi.fn() } as never,
      null,
    );

    const result = await engine.generate({
      sessionId: "sess-emergency",
      facilityId: "facility-001",
      complaintCategory: "CHEST_PAIN",
      chiefComplaintText: "Chest pain and pressure",
      mode: "RAPID",
      priority: "URGENT",
      patientId: "patient-001",
    });

    expect(result.isEmergency).toBe(true);
    expect(result.source).toBe("deterministic");
    expect(result.sections.flatMap((section) => section.questions).some((question) => question.source === "ai_suggested")).toBe(false);
    expect(result.runtime.outcome).toBe("blocked");
    expect(result.runtime.fallbackReason).toBe("deterministic_only");
  });

  it("covers FALL success path with healthy checklist and summary metadata", async () => {
    const engine = new ChecklistEngineService(
      routineEmergencyCheck,
      merger,
      autoPopulate,
      buildQuestionBank(),
      { generateChecklist: vi.fn().mockResolvedValue(buildChecklistLlmResult()) } as never,
      null,
    );

    const checklist = await engine.generate({
      sessionId: "sess-fall-success",
      facilityId: "facility-001",
      complaintCategory: "FALL",
      chiefComplaintText: "Unwitnessed fall with hip pain",
      mode: "RAPID",
      priority: "URGENT",
      patientId: "patient-001",
    });

    expect(checklist.runtime.outcome).toBe("success");
    expect(checklist.runtime.provider).toBe("openai");
    expect(checklist.runtime.promptId).toBe("generate-checklist");
    expect(checklist.sections.flatMap((section) => section.questions).some((question) => question.source === "ai_suggested")).toBe(true);

    const summary = await new SummaryService(
      buildMockRepo(),
      buildMockPrisma(),
      buildReadinessService(buildReadiness("READY")),
      { generateSummary: vi.fn().mockResolvedValue(buildSummaryLlmResult()) } as never,
    ).generate({
      sessionId: "sess-001",
      userId: "user-001",
      nurseRecommendation: "Request x-ray order and pain guidance.",
    });

    expect(summary.state).toBe("READY");
    expect(summary.provenance.outcome).toBe("success");
    expect(summary.provenance.provider).toBe("openai");
    expect(summary.provenance.promptId).toBe("generate-summary");
  });

  it("covers FALL degraded path with truthful fallback metadata", async () => {
    const degradedChecklistResult = buildChecklistLlmResult({
      data: { complaintCategory: "FALL", sections: [] },
      provider: "deterministic",
      model: "empty-fallback-v1",
      fallbackUsed: true,
      fallbackReason: "provider_error",
      providerState: "unavailable",
      outcome: "fallback",
    });
    const engine = new ChecklistEngineService(
      routineEmergencyCheck,
      merger,
      autoPopulate,
      buildQuestionBank(),
      { generateChecklist: vi.fn().mockResolvedValue(degradedChecklistResult) } as never,
      null,
    );

    const checklist = await engine.generate({
      sessionId: "sess-fall-degraded",
      facilityId: "facility-001",
      complaintCategory: "FALL",
      chiefComplaintText: "Unwitnessed fall with hip pain",
      mode: "RAPID",
      priority: "URGENT",
      patientId: "patient-001",
    });

    expect(checklist.runtime.outcome).toBe("fallback");
    expect(checklist.runtime.fallbackReason).toBe("provider_error");
    expect(checklist.runtime.aiSuggestionsPresent).toBe(false);

    const summary = await new SummaryService(
      buildMockRepo(),
      buildMockPrisma(),
      buildReadinessService(buildReadiness("READY")),
      { generateSummary: vi.fn().mockRejectedValue(new Error("provider_error")) } as never,
    ).generate({
      sessionId: "sess-001",
      userId: "user-001",
      nurseRecommendation: "Request x-ray order and pain guidance.",
    });

    expect(summary.provenance.outcome).toBe("fallback");
    expect(summary.provenance.fallbackReason).toBe("provider_error");
    expect(summary.communication?.sbar.state).toBe("fallback");
  });

  it("covers SHORTNESS_OF_BREATH blocked-summary behavior", async () => {
    const summaryService = new SummaryService(
      buildMockRepo(),
      buildMockPrisma({
        chiefComplaintText: "Shortness of breath after therapy",
        complaintCategory: { code: "SHORTNESS_OF_BREATH", label: "Shortness of Breath" },
      }),
      buildReadinessService(buildReadiness("BLOCKED")),
      { generateSummary: vi.fn() } as never,
    );

    const summary = await summaryService.getBySessionId("sess-001");

    expect(summary.state).toBe("GENERATION_BLOCKED");
    expect(summary.provenance.outcome).toBe("blocked");
    expect(summary.guardrails.missingCriticalData[0]?.label).toBe("Current vitals");
  });

  it("covers GENERIC deterministic-only AI-off behavior without provider calls", async () => {
    const llmService = new LLMService(
      buildConfig({
        controls: {
          checklistAugmentationEnabled: false,
          summarySynthesisEnabled: false,
        },
      }),
      new SafetyService(),
      new FallbackService({ failureThreshold: 3, cooldownMs: 300_000 }),
    );
    const checklistSpy = vi.spyOn(llmService, "generateChecklist");
    const summarySpy = vi.spyOn(llmService, "generateSummary");

    const engine = new ChecklistEngineService(
      emergencyCheck,
      merger,
      autoPopulate,
      buildQuestionBank(),
      llmService as never,
      null,
    );

    const checklist = await engine.generate({
      sessionId: "sess-generic",
      facilityId: "facility-001",
      complaintCategory: "GENERIC",
      chiefComplaintText: "General concern",
      mode: "RAPID",
      priority: "ROUTINE",
      patientId: "patient-001",
    });

    const summary = await new SummaryService(
      buildMockRepo(),
      buildMockPrisma({
        chiefComplaintText: "General concern",
        complaintCategory: { code: "OTHER", label: "Other" },
      }),
      buildReadinessService(buildReadiness("READY")),
      llmService,
    ).generate({
      sessionId: "sess-001",
      userId: "user-001",
      nurseRecommendation: "",
    });

    expect(checklistSpy).toHaveBeenCalledOnce();
    expect(summarySpy).toHaveBeenCalledOnce();
    expect(checklist.runtime.outcome).toBe("disabled");
    expect(checklist.runtime.fallbackReason).toBe("deterministic_only");
    expect(summary.provenance.outcome).toBe("disabled");
    expect(summary.provenance.fallbackReason).toBe("deterministic_only");
  });
});
