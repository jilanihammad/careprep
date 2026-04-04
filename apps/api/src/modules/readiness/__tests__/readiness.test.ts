import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { PrismaClient } from "@careprep/db";
import { ReadinessService } from "../services/readiness.service.js";
import { GenericRule } from "../rules/generic.rule.js";
import { ChestPainRule } from "../rules/chest-pain.rule.js";
import { FallRule } from "../rules/fall.rule.js";
import { ShortnessOfBreathRule } from "../rules/shortness-of-breath.rule.js";
import { getRuleForCategory, listRegisteredRules } from "../rules/readiness-rules.registry.js";
import type { GlobalEventBus } from "../../../events/event-bus.js";

// ============================
// Test helpers
// ============================

function buildMockPrisma(sessionOverrides: Record<string, unknown> = {}) {
  const defaultSession = {
    id: "sess-001",
    complaintCategory: { code: "GENERIC", label: "Generic" },
    responsesJson: { answers: {} },
    ...sessionOverrides,
  };

  return {
    session: {
      findUnique: vi.fn().mockResolvedValue(defaultSession),
      update: vi.fn().mockResolvedValue(defaultSession),
    },
  } as unknown as PrismaClient;
}

function buildMockEventBus(): GlobalEventBus {
  return {
    emitDomainEvent: vi.fn(),
    onDomainEvent: vi.fn(),
  } as unknown as GlobalEventBus;
}

function makeAnswers(keys: string[]): {
  answers: Record<string, { value: string; answeredAt: string }>;
} {
  const answers: Record<string, { value: string; answeredAt: string }> = {};
  for (const k of keys) {
    answers[k] = { value: "yes", answeredAt: new Date().toISOString() };
  }
  return { answers };
}

// ============================
// Rule Unit Tests
// ============================
describe("Readiness Rules", () => {
  it("generic rule requires patient ID, complaint, and basic vitals", () => {
    const rule = new GenericRule();
    const fields = rule.requiredFields();
    expect(fields.length).toBe(5);
    expect(fields.map((f) => f.questionId)).toContain("patient_id");
    expect(fields.map((f) => f.questionId)).toContain("chief_complaint");
    expect(fields.map((f) => f.questionId)).toContain("vitals_bp");
  });

  it("chest pain rule requires vitals, meds, allergies, pain assessment", () => {
    const rule = new ChestPainRule();
    const fields = rule.requiredFields();
    expect(fields.map((f) => f.questionId)).toContain("medications_current");
    expect(fields.map((f) => f.questionId)).toContain("allergies_list");
    expect(fields.map((f) => f.questionId)).toContain("pain_severity");
    expect(fields.map((f) => f.questionId)).toContain("vitals_spo2");
  });

  it("fall rule requires neuro check and injury assessment", () => {
    const rule = new FallRule();
    const fields = rule.requiredFields();
    expect(fields.map((f) => f.questionId)).toContain("neuro_gcs");
    expect(fields.map((f) => f.questionId)).toContain("injury_location");
    expect(fields.map((f) => f.questionId)).toContain("fall_witnessed");
  });

  it("shortness of breath rule requires SpO2, breath sounds, onset", () => {
    const rule = new ShortnessOfBreathRule();
    const fields = rule.requiredFields();
    expect(fields.map((f) => f.questionId)).toContain("vitals_spo2");
    expect(fields.map((f) => f.questionId)).toContain("breath_sounds");
    expect(fields.map((f) => f.questionId)).toContain("sob_onset");
  });
});

// ============================
// Registry Tests
// ============================
describe("Readiness Rules Registry", () => {
  it("returns specific rule for registered category", () => {
    const rule = getRuleForCategory("CHEST_PAIN");
    expect(rule.code).toBe("CHEST_PAIN");
  });

  it("falls back to generic rule for unknown category", () => {
    const rule = getRuleForCategory("UNKNOWN_CATEGORY");
    expect(rule.code).toBe("GENERIC");
  });

  it("lists all registered rules", () => {
    const rules = listRegisteredRules();
    expect(rules).toContain("CHEST_PAIN");
    expect(rules).toContain("FALL");
    expect(rules).toContain("SHORTNESS_OF_BREATH");
  });
});

// ============================
// ReadinessService Tests
// ============================
describe("ReadinessService", () => {
  let service: ReadinessService;
  let prisma: ReturnType<typeof buildMockPrisma>;
  let eventBus: GlobalEventBus;

  beforeEach(() => {
    vi.useFakeTimers();
    prisma = buildMockPrisma();
    eventBus = buildMockEventBus();
    service = new ReadinessService(prisma, eventBus);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Helper: evaluate with debounce — advances timers then awaits result. */
  function evaluateWithDebounce(svc: ReadinessService, sessionId: string) {
    const promise = svc.evaluate(sessionId);
    vi.advanceTimersByTime(500);
    return promise;
  }

  it("returns READY when all required fields are answered", async () => {
    const genericFields = new GenericRule().requiredFields().map((f) => f.questionId);
    const answers = makeAnswers(genericFields);
    prisma = buildMockPrisma({ responsesJson: answers });
    service = new ReadinessService(prisma, eventBus);

    const result = await evaluateWithDebounce(service, "sess-001");

    expect(result.status).toBe("READY");
    expect(result.missingFields).toHaveLength(0);
    expect(result.score).toBe(result.maxScore);
  });

  it("returns NOT_READY with missing fields when incomplete", async () => {
    // Only answer 2 of 5 required fields
    const answers = makeAnswers(["patient_id", "chief_complaint"]);
    prisma = buildMockPrisma({ responsesJson: answers });
    service = new ReadinessService(prisma, eventBus);

    const result = await evaluateWithDebounce(service, "sess-001");

    expect(result.status).toBe("NOT_READY");
    expect(result.missingFields.length).toBeGreaterThan(0);
    expect(result.score).toBeLessThan(result.maxScore);
    expect(result.missingFields.map((f) => f.questionId)).toContain("vitals_bp");
  });

  it("missing fields include code field (AC5)", async () => {
    const answers = makeAnswers(["patient_id"]);
    prisma = buildMockPrisma({ responsesJson: answers });
    service = new ReadinessService(prisma, eventBus);

    const result = await evaluateWithDebounce(service, "sess-001");

    expect(result.missingFields.length).toBeGreaterThan(0);
    for (const f of result.missingFields) {
      expect(f.code).toBe("MISSING_REQUIRED_FIELD");
    }
  });

  it("debounce collapses rapid calls into one evaluation (AC14)", async () => {
    const genericFields = new GenericRule().requiredFields().map((f) => f.questionId);
    const answers = makeAnswers(genericFields);
    prisma = buildMockPrisma({ responsesJson: answers });
    service = new ReadinessService(prisma, eventBus);

    // Fire 3 rapid evaluations — only the last should execute
    service.evaluate("sess-001");
    service.evaluate("sess-001");
    const lastPromise = service.evaluate("sess-001");

    vi.advanceTimersByTime(500);
    const result = await lastPromise;

    expect(result.status).toBe("READY");
    // Only one actual DB call should have been made (debounced)
    expect(prisma.session.findUnique).toHaveBeenCalledTimes(1);
  });

  it("override returns OVERRIDE status with override info", async () => {
    prisma = buildMockPrisma({ responsesJson: makeAnswers(["patient_id"]) });
    service = new ReadinessService(prisma, eventBus);

    const overridePromise = service.override("sess-001", {
      userId: "nurse-001",
      userName: "Jane Doe RN",
      reason: "Patient in acute distress, proceeding per clinical judgment",
    });
    await vi.advanceTimersByTimeAsync(500);
    const result = await overridePromise;

    expect(result.status).toBe("OVERRIDE");
    expect(result.overrideInfo).toBeDefined();
    expect(result.overrideInfo!.userId).toBe("nurse-001");
    expect(result.overrideInfo!.reason).toContain("acute distress");
    expect(eventBus.emitDomainEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: "PHI_ACCESS", action: "readiness_override" }),
    );
  });

  it("throws NotFoundError for non-existent session", async () => {
    vi.mocked(prisma.session.findUnique).mockResolvedValue(null);

    const promise = service.evaluate("nonexistent");
    vi.advanceTimersByTime(500);
    await expect(promise).rejects.toThrow("not found");
  });

  it("handles skipped answers as unanswered", async () => {
    const answers = {
      answers: {
        patient_id: { value: "yes", answeredAt: new Date().toISOString() },
        chief_complaint: { value: "pain", answeredAt: new Date().toISOString(), skipped: true },
      },
    };
    prisma = buildMockPrisma({ responsesJson: answers });
    service = new ReadinessService(prisma, eventBus);

    const result = await evaluateWithDebounce(service, "sess-001");

    expect(result.status).toBe("NOT_READY");
    expect(result.missingFields.map((f) => f.questionId)).toContain("chief_complaint");
  });

  it("evaluates chest pain rule for CHEST_PAIN category", async () => {
    const chestPainFields = new ChestPainRule().requiredFields().map((f) => f.questionId);
    const answers = makeAnswers(chestPainFields);
    prisma = buildMockPrisma({
      complaintCategory: { code: "CHEST_PAIN", label: "Chest Pain" },
      responsesJson: answers,
    });
    service = new ReadinessService(prisma, eventBus);

    const result = await evaluateWithDebounce(service, "sess-001");

    expect(result.status).toBe("READY");
    expect(result.maxScore).toBe(chestPainFields.length);
  });
});
