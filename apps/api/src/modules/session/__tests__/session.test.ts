import { describe, it, expect, vi, beforeEach } from "vitest";
import { resolveStatusAlias } from "@careprep/shared";
import { SessionService } from "../services/session.service.js";
import { StateMachineService } from "../services/state-machine.service.js";
import { EmergencyCheckService } from "../services/emergency-check.service.js";
import { ChecklistMergerService } from "../services/checklist-merger.service.js";
import { ChecklistEngineService } from "../services/checklist-engine.service.js";
import { AutoPopulateService } from "../services/auto-populate.service.js";
import { validateResponse } from "../validators/response-validator.js";
import { isValidTransition } from "../validators/state-transition.js";
import { createSessionSchema } from "../dtos/create-session.dto.js";
import { selectComplaintSchema } from "../dtos/select-complaint.dto.js";
import { generateChecklistSchema } from "../dtos/generate-checklist.dto.js";
import { updateResponseSchema } from "../dtos/update-response.dto.js";
import type { ISessionRepository } from "../interfaces/session-repository.interface.js";
import type { Session, SessionMode, SessionPriority, SessionStatus } from "@careprep/db";
import type { IReadinessService } from "../../readiness/interfaces/readiness-service.interface.js";

// ============================
// Test helpers
// ============================

function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    id: "sess-001",
    userId: "user-001",
    patientId: "pat-001",
    facilityId: "fac-001",
    complaintCategoryId: "cat-001",
    chiefComplaintText: "Fever and chills",
    mode: "FULL" as SessionMode,
    priority: "ROUTINE" as SessionPriority,
    status: "IN_PROGRESS" as SessionStatus,
    checklistJson: null,
    responsesJson: null,
    readinessJson: null,
    summaryText: null,
    handoffText: null,
    promptVersion: null,
    providerMetadata: { version: 1, idempotencyKey: "key-001" },
    createdAt: new Date("2025-01-01"),
    updatedAt: new Date("2025-01-01"),
    completedAt: null,
    durationSeconds: null,
    ...overrides,
  };
}

function buildMockRepo(): ISessionRepository {
  return {
    findById: vi.fn(),
    findByIdempotencyKey: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    findByPatient: vi.fn(),
    findByFacility: vi.fn(),
    findByPatientWithStatus: vi.fn(),
    findActiveSessionIds: vi.fn().mockResolvedValue(new Map()),
    findCategoryCode: vi.fn().mockResolvedValue("OTHER"),
  };
}

function buildMockEventBus() {
  return { emitDomainEvent: vi.fn() };
}

function buildMockReadinessService(): IReadinessService {
  return {
    evaluate: vi.fn().mockResolvedValue({
      sessionId: "sess-001",
      status: "READY",
      blockers: [],
      warnings: [],
      proceed: { summaryGeneration: "allowed" },
      evaluatedAt: new Date().toISOString(),
      score: 0,
      maxScore: 0,
      emergency: { active: false, protocol: null },
    }),
    override: vi.fn(),
  };
}

function buildChecklistEngine() {
  const emergencyCheck = new EmergencyCheckService();
  const merger = new ChecklistMergerService();
  const autoPopulate = new AutoPopulateService();
  return new ChecklistEngineService(emergencyCheck, merger, autoPopulate, null, null);
}

// ============================
// SessionService — CRUD
// ============================
describe("SessionService", () => {
  let service: SessionService;
  let repo: ISessionRepository;
  let stateMachine: StateMachineService;
  let eventBus: ReturnType<typeof buildMockEventBus>;
  let readinessService: IReadinessService;

  beforeEach(() => {
    repo = buildMockRepo();
    stateMachine = new StateMachineService();
    eventBus = buildMockEventBus();
    readinessService = buildMockReadinessService();
    const engine = buildChecklistEngine();
    service = new SessionService(
      repo,
      stateMachine,
      engine,
      readinessService,
      eventBus,
      "cat-001",
    );
  });

  it("creates a session and returns output", async () => {
    vi.mocked(repo.findByIdempotencyKey).mockResolvedValue(null);
    vi.mocked(repo.create).mockResolvedValue(makeSession());

    const result = await service.create({
      userId: "user-001",
      patientId: "pat-001",
      facilityId: "fac-001",
      chiefComplaintText: "Fever and chills",
      mode: "FULL",
      idempotencyKey: "key-001",
    });

    expect(repo.create).toHaveBeenCalled();
    expect(result.id).toBe("sess-001");
    expect(result.status).toBe("IN_PROGRESS");
  });

  it("returns existing session on duplicate idempotency key", async () => {
    vi.mocked(repo.findByIdempotencyKey).mockResolvedValue(makeSession());

    const result = await service.create({
      userId: "user-001",
      patientId: "pat-001",
      facilityId: "fac-001",
      chiefComplaintText: "Fever and chills",
      mode: "FULL",
      idempotencyKey: "key-001",
    });

    expect(repo.create).not.toHaveBeenCalled();
    expect(result.id).toBe("sess-001");
  });

  it("gets a session by id", async () => {
    vi.mocked(repo.findById).mockResolvedValue(makeSession());

    const result = await service.getById("sess-001", "fac-001");

    expect(repo.findById).toHaveBeenCalledWith("sess-001", "fac-001");
    expect(result.id).toBe("sess-001");
  });

  it("throws NotFoundError for missing session", async () => {
    vi.mocked(repo.findById).mockResolvedValue(null);

    await expect(service.getById("missing", "fac-001")).rejects.toThrow("not found");
  });
});

// ============================
// State Machine
// ============================
describe("StateMachineService", () => {
  const sm = new StateMachineService();

  it("allows IN_PROGRESS → READY", () => {
    expect(() => sm.validateTransition("IN_PROGRESS", "READY")).not.toThrow();
  });

  it("allows IN_PROGRESS → ABANDONED", () => {
    expect(() => sm.validateTransition("IN_PROGRESS", "ABANDONED")).not.toThrow();
  });

  it("allows READY → COMPLETED", () => {
    expect(() => sm.validateTransition("READY", "COMPLETED")).not.toThrow();
  });

  it("rejects IN_PROGRESS → COMPLETED (must go through READY)", () => {
    expect(() => sm.validateTransition("IN_PROGRESS", "COMPLETED")).toThrow("Cannot transition");
  });

  it("rejects COMPLETED → IN_PROGRESS", () => {
    expect(() => sm.validateTransition("COMPLETED", "IN_PROGRESS")).toThrow(
      "No transitions allowed",
    );
  });

  it("rejects ABANDONED → anything", () => {
    expect(() => sm.validateTransition("ABANDONED", "READY")).toThrow("No transitions allowed");
  });

  it("identifies terminal states", () => {
    expect(sm.isTerminal("COMPLETED")).toBe(true);
    expect(sm.isTerminal("ABANDONED")).toBe(true);
    expect(sm.isTerminal("IN_PROGRESS")).toBe(false);
    expect(sm.isTerminal("READY")).toBe(false);
  });
});

describe("isValidTransition", () => {
  it("validates correct transitions", () => {
    expect(isValidTransition("IN_PROGRESS", "READY")).toBe(true);
    expect(isValidTransition("IN_PROGRESS", "ABANDONED")).toBe(true);
    expect(isValidTransition("READY", "COMPLETED")).toBe(true);
  });

  it("rejects invalid transitions", () => {
    expect(isValidTransition("IN_PROGRESS", "COMPLETED")).toBe(false);
    expect(isValidTransition("READY", "IN_PROGRESS")).toBe(false);
    expect(isValidTransition("COMPLETED", "READY")).toBe(false);
    expect(isValidTransition("ABANDONED", "IN_PROGRESS")).toBe(false);
  });
});

// ============================
// Session Status Transitions
// ============================
describe("SessionService — status transitions", () => {
  let service: SessionService;
  let repo: ISessionRepository;
  let readinessService: IReadinessService;

  beforeEach(() => {
    repo = buildMockRepo();
    readinessService = buildMockReadinessService();
    const stateMachine = new StateMachineService();
    const engine = buildChecklistEngine();
    service = new SessionService(repo, stateMachine, engine, readinessService, null, "cat-001");
  });

  it("transitions IN_PROGRESS → READY", async () => {
    vi.mocked(repo.findById).mockResolvedValue(makeSession({ status: "IN_PROGRESS" }));
    vi.mocked(repo.update).mockResolvedValue(makeSession({ status: "READY" as SessionStatus }));

    const result = await service.updateStatus("sess-001", "fac-001", "READY");
    expect(result.status).toBe("READY");
  });

  it("rejects invalid transition IN_PROGRESS → COMPLETED", async () => {
    vi.mocked(repo.findById).mockResolvedValue(makeSession({ status: "IN_PROGRESS" }));

    await expect(service.updateStatus("sess-001", "fac-001", "COMPLETED")).rejects.toThrow(
      "Cannot transition",
    );
  });
});

// ============================
// Emergency Check
// ============================
describe("EmergencyCheckService", () => {
  const emergencyService = new EmergencyCheckService();

  it("triggers emergency for chest pain", () => {
    const result = emergencyService.check("Patient reports chest pain", "CHEST_PAIN");
    expect(result.isEmergency).toBe(true);
    expect(result.protocol).toBe("CARDIAC_EMERGENCY");
    expect(result.contacts.length).toBeGreaterThan(0);
    expect(result.instructions.length).toBeGreaterThan(0);
  });

  it("triggers emergency for fall category", () => {
    const result = emergencyService.check("Patient fell in hallway", "FALL");
    expect(result.isEmergency).toBe(true);
    expect(result.protocol).toBe("FALL_HEAD_INJURY");
  });

  it("does NOT trigger emergency for fever", () => {
    const result = emergencyService.check("Patient has a fever of 101F", "FEVER");
    expect(result.isEmergency).toBe(false);
    expect(result.protocol).toBeNull();
    expect(result.contacts).toEqual([]);
  });

  it("does NOT trigger emergency for pain", () => {
    const result = emergencyService.check("Patient reports knee pain", "PAIN");
    expect(result.isEmergency).toBe(false);
  });
});

// ============================
// Checklist Merger
// ============================
describe("ChecklistMergerService", () => {
  const merger = new ChecklistMergerService();

  it("required questions are always present", () => {
    const sections = merger.merge({
      emergencyQuestions: [],
      requiredQuestions: [
        { id: "r1", text: "Blood pressure", type: "FREE_TEXT", required: true, source: "required" },
      ],
      llmQuestions: [
        { id: "l1", text: "Other symptoms", type: "FREE_TEXT", required: false, source: "llm" },
      ],
      autoPopulatedQuestions: [],
    });

    const allQuestions = sections.flatMap((s) => s.questions);
    expect(allQuestions.find((q) => q.id === "r1")).toBeDefined();
    expect(allQuestions.find((q) => q.id === "l1")).toBeDefined();
  });

  it("LLM questions are merged with required", () => {
    const sections = merger.merge({
      emergencyQuestions: [],
      requiredQuestions: [
        { id: "r1", text: "Vitals check", type: "YES_NO", required: true, source: "required" },
      ],
      llmQuestions: [
        { id: "l1", text: "Recent travel", type: "YES_NO", required: false, source: "llm" },
        { id: "l2", text: "Medication changes", type: "FREE_TEXT", required: false, source: "llm" },
      ],
      autoPopulatedQuestions: [],
    });

    const allQuestions = sections.flatMap((s) => s.questions);
    expect(allQuestions).toHaveLength(3);
  });

  it("deduplicates questions by text (case-insensitive)", () => {
    const sections = merger.merge({
      emergencyQuestions: [],
      requiredQuestions: [
        { id: "r1", text: "Blood Pressure", type: "FREE_TEXT", required: true, source: "required" },
      ],
      llmQuestions: [
        { id: "l1", text: "blood pressure", type: "FREE_TEXT", required: false, source: "llm" },
      ],
      autoPopulatedQuestions: [],
    });

    const allQuestions = sections.flatMap((s) => s.questions);
    expect(allQuestions).toHaveLength(1);
    // Required version should win (earlier in merge order)
    expect(allQuestions[0]!.source).toBe("required");
  });

  it("orders: emergency → required → llm → auto_populated", () => {
    const sections = merger.merge({
      emergencyQuestions: [
        { id: "e1", text: "Assess ABCs", type: "YES_NO", required: true, source: "emergency" },
      ],
      requiredQuestions: [
        { id: "r1", text: "Vitals", type: "FREE_TEXT", required: true, source: "required" },
      ],
      llmQuestions: [
        { id: "l1", text: "History", type: "FREE_TEXT", required: false, source: "llm" },
      ],
      autoPopulatedQuestions: [
        {
          id: "a1",
          text: "Temperature",
          type: "NUMERIC",
          required: false,
          source: "auto_populated",
        },
      ],
    });

    const allQuestions = sections.flatMap((s) => s.questions);
    const sources = allQuestions.map((q) => q.source);
    expect(sources).toEqual(["emergency", "required", "llm", "auto_populated"]);
  });
});

// ============================
// Response Validation
// ============================
describe("validateResponse", () => {
  it("passes valid FREE_TEXT response", () => {
    const question = {
      id: "q1",
      text: "Describe",
      type: "FREE_TEXT",
      required: true,
      source: "required" as const,
    };
    expect(validateResponse(question, "Some text")).toBeNull();
  });

  it("fails FREE_TEXT with non-string value", () => {
    const question = {
      id: "q1",
      text: "Describe",
      type: "FREE_TEXT",
      required: true,
      source: "required" as const,
    };
    expect(validateResponse(question, 42)).toBe("FREE_TEXT answer must be a string");
  });

  it("passes valid YES_NO response", () => {
    const question = {
      id: "q1",
      text: "Check?",
      type: "YES_NO",
      required: true,
      source: "required" as const,
    };
    expect(validateResponse(question, true)).toBeNull();
  });

  it("fails YES_NO with string value", () => {
    const question = {
      id: "q1",
      text: "Check?",
      type: "YES_NO",
      required: true,
      source: "required" as const,
    };
    expect(validateResponse(question, "yes")).toBe("YES_NO answer must be a boolean");
  });

  it("passes valid NUMERIC response", () => {
    const question = {
      id: "q1",
      text: "Rate",
      type: "NUMERIC",
      required: true,
      source: "required" as const,
    };
    expect(validateResponse(question, 7)).toBeNull();
  });

  it("fails NUMERIC with string value", () => {
    const question = {
      id: "q1",
      text: "Rate",
      type: "NUMERIC",
      required: true,
      source: "required" as const,
    };
    expect(validateResponse(question, "seven")).toBe("NUMERIC answer must be a number");
  });

  it("passes skipped responses regardless of type", () => {
    const question = {
      id: "q1",
      text: "Required",
      type: "FREE_TEXT",
      required: true,
      source: "required" as const,
    };
    expect(validateResponse(question, null, true)).toBeNull();
  });

  it("fails required question with null value when not skipped", () => {
    const question = {
      id: "q1",
      text: "Required",
      type: "FREE_TEXT",
      required: true,
      source: "required" as const,
    };
    expect(validateResponse(question, null)).toBe("Required question must have a value");
  });
});

// ============================
// STAT Mode — Short-form Checklist
// ============================
describe("ChecklistEngineService — STAT mode", () => {
  it("generates short-form checklist (required only, no LLM)", async () => {
    const emergencyCheck = new EmergencyCheckService();
    const merger = new ChecklistMergerService();
    const autoPopulate = new AutoPopulateService();

    const mockQuestionBank = {
      selectQuestions: vi.fn().mockResolvedValue({
        questions: [
          { id: "r1", questionText: "Vitals check", answerType: "YES_NO", isRequired: true },
          { id: "r2", questionText: "Pain level", answerType: "NUMERIC", isRequired: true },
          { id: "o1", questionText: "Recent travel?", answerType: "YES_NO", isRequired: false },
        ],
      }),
    };

    const engine = new ChecklistEngineService(
      emergencyCheck,
      merger,
      autoPopulate,
      mockQuestionBank,
      null,
    );

    const result = await engine.generate({
      sessionId: "sess-001",
      facilityId: "fac-001",
      complaintCategory: "FEVER",
      chiefComplaintText: "High fever",
      mode: "FULL",
      priority: "STAT",
      patientId: "pat-001",
    });

    // STAT mode should only include required questions
    const allQuestions = result.sections.flatMap((s) => s.questions);
    const requiredOnly = allQuestions.filter((q) => q.required);
    expect(requiredOnly.length).toBe(allQuestions.length);
    expect(result.source).toBe("deterministic");
  });
});

// ============================
// Checklist Engine — Emergency + Non-emergency
// ============================
describe("ChecklistEngineService — emergency handling", () => {
  it("includes emergency questions for chest pain", async () => {
    const emergencyCheck = new EmergencyCheckService();
    const merger = new ChecklistMergerService();
    const autoPopulate = new AutoPopulateService();

    const engine = new ChecklistEngineService(emergencyCheck, merger, autoPopulate, null, null);

    const result = await engine.generate({
      sessionId: "sess-001",
      facilityId: "fac-001",
      complaintCategory: "CHEST_PAIN",
      chiefComplaintText: "Chest pain radiating to arm",
      mode: "FULL",
      priority: "ROUTINE",
      patientId: "pat-001",
    });

    expect(result.isEmergency).toBe(true);
    expect(result.emergencyProtocol).toBe("CARDIAC_EMERGENCY");
    const emergencySection = result.sections.find((s) => s.title === "Emergency Assessment");
    expect(emergencySection).toBeDefined();
    expect(emergencySection!.questions.length).toBeGreaterThan(0);
  });
});

// ============================
// Session List (new endpoint)
// ============================
describe("SessionService — listByPatient", () => {
  let service: SessionService;
  let repo: ISessionRepository;
  let readinessService: IReadinessService;

  beforeEach(() => {
    repo = buildMockRepo();
    readinessService = buildMockReadinessService();
    const stateMachine = new StateMachineService();
    const engine = buildChecklistEngine();
    service = new SessionService(repo, stateMachine, engine, readinessService, null, "cat-001");
  });

  it("returns all sessions for a patient when no status filter", async () => {
    const sessions = [
      makeSession({ id: "s1", status: "IN_PROGRESS" }),
      makeSession({ id: "s2", status: "COMPLETED" as SessionStatus }),
    ];
    vi.mocked(repo.findByPatient).mockResolvedValue(sessions);

    const result = await service.listByPatient("pat-001", "fac-001");
    expect(result).toHaveLength(2);
    expect(repo.findByPatient).toHaveBeenCalledWith("pat-001", "fac-001");
  });

  it("filters sessions by status when statuses provided", async () => {
    const sessions = [makeSession({ id: "s1", status: "IN_PROGRESS" })];
    vi.mocked(repo.findByPatientWithStatus).mockResolvedValue(sessions);

    const result = await service.listByPatient("pat-001", "fac-001", {
      statuses: ["IN_PROGRESS", "READY"],
    });
    expect(result).toHaveLength(1);
    expect(repo.findByPatientWithStatus).toHaveBeenCalledWith(
      "pat-001",
      "fac-001",
      ["IN_PROGRESS", "READY"],
    );
  });

  it("returns empty array when no sessions match", async () => {
    vi.mocked(repo.findByPatientWithStatus).mockResolvedValue([]);

    const result = await service.listByPatient("pat-001", "fac-001", {
      statuses: ["IN_PROGRESS"],
    });
    expect(result).toHaveLength(0);
  });
});

// ============================
// Session List — Facility-wide
// ============================
describe("SessionService — listByFacility", () => {
  let service: SessionService;
  let repo: ISessionRepository;
  let readinessService: IReadinessService;

  beforeEach(() => {
    repo = buildMockRepo();
    readinessService = buildMockReadinessService();
    const stateMachine = new StateMachineService();
    const engine = buildChecklistEngine();
    service = new SessionService(repo, stateMachine, engine, readinessService, null, "cat-001");
  });

  it("returns all sessions for a facility", async () => {
    const sessions = [
      makeSession({ id: "s1", status: "IN_PROGRESS" }),
      makeSession({ id: "s2", status: "COMPLETED" as SessionStatus }),
    ];
    vi.mocked(repo.findByFacility).mockResolvedValue(sessions);

    const result = await service.listByFacility("fac-001");
    expect(result).toHaveLength(2);
    expect(repo.findByFacility).toHaveBeenCalledWith("fac-001", undefined);
  });

  it("filters by status when provided", async () => {
    vi.mocked(repo.findByFacility).mockResolvedValue([makeSession()]);

    const result = await service.listByFacility("fac-001", {
      statuses: ["IN_PROGRESS", "READY"],
    });
    expect(result).toHaveLength(1);
    expect(repo.findByFacility).toHaveBeenCalledWith("fac-001", ["IN_PROGRESS", "READY"]);
  });
});

// ============================
// Status Alias Resolution
// ============================
describe("resolveStatusAlias", () => {
  it("maps 'active' to IN_PROGRESS and READY", () => {
    expect(resolveStatusAlias("active")).toEqual(["IN_PROGRESS", "READY"]);
  });

  it("maps 'completed' to COMPLETED", () => {
    expect(resolveStatusAlias("completed")).toEqual(["COMPLETED"]);
  });

  it("passes through unknown values as-is", () => {
    expect(resolveStatusAlias("ABANDONED")).toEqual(["ABANDONED"]);
  });
});

// ============================
// DTO Validation
// ============================
describe("DTO Schemas", () => {
  describe("createSessionSchema", () => {
    it("accepts valid input", () => {
      const result = createSessionSchema.safeParse({
        patientId: "a0000000-0000-0000-0000-000000000001",
        chiefComplaintText: "Patient has a fever",
        mode: "FULL",
        idempotencyKey: "abc-123",
      });
      expect(result.success).toBe(true);
    });

    it("defaults chiefComplaintText and mode when omitted", () => {
      const result = createSessionSchema.safeParse({
        patientId: "a0000000-0000-0000-0000-000000000001",
        idempotencyKey: "abc-123",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.chiefComplaintText).toBe("General assessment");
        expect(result.data.mode).toBe("RAPID");
      }
    });

    it("rejects invalid patient ID", () => {
      const result = createSessionSchema.safeParse({
        patientId: "not-a-uuid",
        chiefComplaintText: "Fever",
        mode: "FULL",
        idempotencyKey: "abc-123",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("selectComplaintSchema", () => {
    it("accepts valid input", () => {
      const result = selectComplaintSchema.safeParse({
        complaintCategoryId: "a0000000-0000-0000-0000-000000000001",
      });
      expect(result.success).toBe(true);
    });
  });

  describe("generateChecklistSchema", () => {
    it("accepts valid input", () => {
      const result = generateChecklistSchema.safeParse({
        idempotencyKey: "gen-key-001",
      });
      expect(result.success).toBe(true);
    });

    it("rejects empty idempotency key", () => {
      const result = generateChecklistSchema.safeParse({
        idempotencyKey: "",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("updateResponseSchema", () => {
    it("accepts valid response", () => {
      const result = updateResponseSchema.safeParse({
        questionId: "q1",
        value: "some answer",
      });
      expect(result.success).toBe(true);
    });
  });
});
