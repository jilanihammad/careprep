import { describe, it, expect, vi, beforeEach } from "vitest";
import type { PrismaClient } from "@careprep/db";
import { ReadinessService } from "../services/readiness.service.js";
import { GenericRule } from "../rules/generic.rule.js";
import { ChestPainRule } from "../rules/chest-pain.rule.js";
import { FallRule } from "../rules/fall.rule.js";
import { ShortnessOfBreathRule } from "../rules/shortness-of-breath.rule.js";
import { getRuleForCategory, listRegisteredRules } from "../rules/readiness-rules.registry.js";
import type { GlobalEventBus } from "../../../events/event-bus.js";

function makeChecklist(
  category: "GENERIC" | "CHEST_PAIN" | "FALL" | "SHORTNESS_OF_BREATH" = "GENERIC",
) {
  if (category === "CHEST_PAIN") {
    return {
      schema_version: 1,
      generatedAt: new Date().toISOString(),
      source: "deterministic" as const,
      sections: [
        {
          id: "assessment",
          title: "Assessment",
          questions: [
            { id: "q-chest-onset", text: "When did the chest pain start?", type: "TIMESTAMP", required: true, source: "required" as const },
            { id: "q-chest-severity", text: "Pain severity (0-10 scale)?", type: "NUMERIC", required: true, source: "required" as const },
            { id: "q-chest-radiating", text: "Is the pain radiating to the arm, jaw, or back?", type: "YES_NO", required: false, source: "llm" as const },
          ],
        },
      ],
    };
  }

  if (category === "FALL") {
    return {
      schema_version: 1,
      generatedAt: new Date().toISOString(),
      source: "deterministic" as const,
      sections: [
        {
          id: "fall",
          title: "Fall Assessment",
          questions: [
            { id: "q-fall-witnessed", text: "Was the fall witnessed?", type: "YES_NO", required: true, source: "required" as const },
            { id: "q-fall-head", text: "Did the resident hit their head?", type: "YES_NO", required: true, source: "required" as const },
            { id: "q-fall-mechanism", text: "Describe mechanism of fall", type: "FREE_TEXT", required: false, source: "llm" as const },
          ],
        },
      ],
    };
  }

  if (category === "SHORTNESS_OF_BREATH") {
    return {
      schema_version: 1,
      generatedAt: new Date().toISOString(),
      source: "deterministic" as const,
      sections: [
        {
          id: "sob",
          title: "Respiratory",
          questions: [
            { id: "q-sob-onset", text: "When did the shortness of breath begin?", type: "TIMESTAMP", required: true, source: "required" as const },
            { id: "q-sob-spo2", text: "Current oxygen saturation (SpO2)?", type: "NUMERIC", required: true, source: "required" as const },
            { id: "q-sob-exertion", text: "Is the dyspnea worse with exertion or at rest?", type: "FREE_TEXT", required: false, source: "llm" as const },
          ],
        },
      ],
    };
  }

  return {
    schema_version: 1,
    generatedAt: new Date().toISOString(),
    source: "deterministic" as const,
    sections: [
      {
        id: "generic",
        title: "General",
        questions: [
          { id: "q-generic-primary", text: "Describe the primary concern", type: "FREE_TEXT", required: true, source: "required" as const },
          { id: "q-generic-onset", text: "When did the issue begin?", type: "TIMESTAMP", required: true, source: "required" as const },
          { id: "q-generic-history", text: "Any relevant recent history or context?", type: "FREE_TEXT", required: false, source: "llm" as const },
        ],
      },
    ],
  };
}

function makeAnswers(keys: string[]) {
  const answers: Record<string, { value: string; answeredAt: string }> = {};
  for (const key of keys) {
    answers[key] = { value: "yes", answeredAt: new Date().toISOString() };
  }
  return { answers };
}

function buildMockPrisma(sessionOverrides: Record<string, unknown> = {}) {
  const defaultSession = {
    id: "sess-001",
    complaintCategory: { code: "GENERIC", label: "Generic" },
    checklistJson: makeChecklist("GENERIC"),
    responsesJson: { answers: {} },
    readinessJson: null,
    providerMetadata: {},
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

describe("Readiness Rules Registry", () => {
  it("returns specific rule for registered category", () => {
    expect(getRuleForCategory("CHEST_PAIN").code).toBe("CHEST_PAIN");
  });

  it("falls back to generic rule for unknown category", () => {
    expect(getRuleForCategory("UNKNOWN_CATEGORY").code).toBe("GENERIC");
  });

  it("lists registered launch rules", () => {
    expect(listRegisteredRules()).toEqual(
      expect.arrayContaining(["CHEST_PAIN", "FALL", "SHORTNESS_OF_BREATH"]),
    );
  });

  it("exposes warning matchers for launch categories", () => {
    expect(new GenericRule().warningMatchers()).not.toHaveLength(0);
    expect(new ChestPainRule().warningMatchers()).not.toHaveLength(0);
    expect(new FallRule().warningMatchers()).not.toHaveLength(0);
    expect(new ShortnessOfBreathRule().warningMatchers()).not.toHaveLength(0);
  });
});

describe("ReadinessService", () => {
  let service: ReadinessService;
  let prisma: ReturnType<typeof buildMockPrisma>;
  let eventBus: GlobalEventBus;

  beforeEach(() => {
    prisma = buildMockPrisma();
    eventBus = buildMockEventBus();
    service = new ReadinessService(prisma, eventBus);
  });

  it("returns READY when all required persisted checklist questions are answered", async () => {
    prisma = buildMockPrisma({
      checklistJson: makeChecklist("GENERIC"),
      responsesJson: makeAnswers(["q-generic-primary", "q-generic-onset"]),
    });
    service = new ReadinessService(prisma, eventBus);

    const result = await service.evaluate("sess-001");

    expect(result.status).toBe("READY_WITH_WARNINGS");
    expect(result.blockers).toHaveLength(0);
    expect(result.score).toBe(2);
    expect(result.maxScore).toBe(2);
  });

  it("returns BLOCKED with blocker findings when required checklist questions are missing", async () => {
    prisma = buildMockPrisma({
      checklistJson: makeChecklist("GENERIC"),
      responsesJson: makeAnswers(["q-generic-primary"]),
    });
    service = new ReadinessService(prisma, eventBus);

    const result = await service.evaluate("sess-001");

    expect(result.status).toBe("BLOCKED");
    expect(result.blockers).toHaveLength(1);
    expect(result.blockers?.[0]?.code).toBe("MISSING_REQUIRED_FIELD");
    expect(result.proceed?.summaryGeneration).toBe("requires_override");
  });

  it("classifies missing recommended chest pain context as warnings", async () => {
    prisma = buildMockPrisma({
      complaintCategory: { code: "CHEST_PAIN", label: "Chest Pain" },
      checklistJson: makeChecklist("CHEST_PAIN"),
      responsesJson: makeAnswers(["q-chest-onset", "q-chest-severity"]),
    });
    service = new ReadinessService(prisma, eventBus);

    const result = await service.evaluate("sess-001");

    expect(result.status).toBe("READY_WITH_WARNINGS");
    expect(result.blockers).toHaveLength(0);
    expect(result.warnings?.map((item) => item.label)).toContain(
      "Is the pain radiating to the arm, jaw, or back?",
    );
  });

  it("supports override while preserving blocker findings", async () => {
    prisma = buildMockPrisma({
      checklistJson: makeChecklist("FALL"),
      responsesJson: makeAnswers(["q-fall-witnessed"]),
    });
    service = new ReadinessService(prisma, eventBus);

    const result = await service.override("sess-001", {
      userId: "nurse-001",
      actorLabel: "Jane Doe RN",
      reason: "Urgent provider callback requested",
    });

    expect(result.status).toBe("OVERRIDE");
    expect(result.blockers?.length).toBeGreaterThan(0);
    expect(result.overrideInfo?.userId).toBe("nurse-001");
    expect(result.proceed?.summaryGeneration).toBe("allowed");
    expect(eventBus.emitDomainEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: "PHI_ACCESS", action: "readiness_override" }),
    );
  });

  it("preserves emergency state alongside blockers and warnings", async () => {
    prisma = buildMockPrisma({
      complaintCategory: { code: "SHORTNESS_OF_BREATH", label: "Shortness of breath" },
      checklistJson: makeChecklist("SHORTNESS_OF_BREATH"),
      responsesJson: makeAnswers(["q-sob-onset"]),
      providerMetadata: { isEmergency: true, emergencyProtocol: "Call EMS now" },
    });
    service = new ReadinessService(prisma, eventBus);

    const result = await service.evaluate("sess-001");

    expect(result.status).toBe("BLOCKED");
    expect(result.emergency?.active).toBe(true);
    expect(result.emergency?.protocol).toBe("Call EMS now");
  });

  it("falls back to the generic rule for unknown categories", async () => {
    prisma = buildMockPrisma({
      complaintCategory: { code: "UNKNOWN_CATEGORY", label: "Unknown" },
      checklistJson: makeChecklist("GENERIC"),
      responsesJson: makeAnswers(["q-generic-primary", "q-generic-onset"]),
    });
    service = new ReadinessService(prisma, eventBus);

    const result = await service.evaluate("sess-001");

    expect(result.status).toBe("READY_WITH_WARNINGS");
    expect(result.warnings?.length).toBeGreaterThan(0);
  });

  it("blocks when checklist has not been generated yet", async () => {
    prisma = buildMockPrisma({
      checklistJson: null,
      responsesJson: { answers: {} },
    });
    service = new ReadinessService(prisma, eventBus);

    const result = await service.evaluate("sess-001");

    expect(result.status).toBe("BLOCKED");
    expect(result.blockers?.[0]?.code).toBe("CHECKLIST_NOT_GENERATED");
  });
});
