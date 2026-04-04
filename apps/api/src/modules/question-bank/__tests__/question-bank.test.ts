import { describe, it, expect, vi, beforeEach } from "vitest";
import { QuestionBankService } from "../services/question-bank.service.js";
import { QuestionSelectionService } from "../services/question-selection.service.js";
import { GovernanceService } from "../services/governance.service.js";
import type { IQuestionBankRepository } from "../interfaces/question-bank-repository.interface.js";
import type { QuestionWithMeta } from "../types/question-bank.types.js";

function makeQuestion(overrides: Partial<QuestionWithMeta> = {}): QuestionWithMeta {
  return {
    id: overrides.id ?? "q-001",
    facilityId: overrides.facilityId ?? null,
    category: overrides.category ?? "PAIN",
    questionText: overrides.questionText ?? "Rate your pain level",
    answerType: overrides.answerType ?? "NUMERIC",
    units: overrides.units ?? null,
    importanceWeight: overrides.importanceWeight ?? 0.8,
    applicableModes: overrides.applicableModes ?? ["RAPID", "FULL"],
    isRequired: overrides.isRequired ?? false,
    isActive: overrides.isActive ?? true,
    isLlmSuggested: overrides.isLlmSuggested ?? false,
    reviewStatus: overrides.reviewStatus ?? "APPROVED",
    version: overrides.version ?? 1,
    createdBy: overrides.createdBy ?? null,
    createdAt: overrides.createdAt ?? new Date(),
    updatedAt: overrides.updatedAt ?? new Date(),
  };
}

function buildMockRepo(): IQuestionBankRepository {
  return {
    findById: vi.fn(),
    findByFacility: vi.fn(),
    findForSelection: vi.fn(),
    findPendingReview: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deactivate: vi.fn(),
    updateReviewStatus: vi.fn(),
  };
}

// ============================
// Question Selection Tests
// ============================
describe("QuestionSelectionService", () => {
  let service: QuestionSelectionService;
  let mockRepo: IQuestionBankRepository;

  beforeEach(() => {
    mockRepo = buildMockRepo();
    service = new QuestionSelectionService(mockRepo);
  });

  it("returns correct questions for complaint + mode", async () => {
    const questions = [
      makeQuestion({
        id: "q-1",
        isRequired: true,
        importanceWeight: 1.0,
        questionText: "Rate your pain level",
      }),
      makeQuestion({ id: "q-2", importanceWeight: 0.9, questionText: "When did the pain start" }),
      makeQuestion({
        id: "q-3",
        importanceWeight: 0.7,
        questionText: "Describe the pain location",
      }),
    ];
    vi.mocked(mockRepo.findForSelection).mockResolvedValue(questions);

    const result = await service.selectQuestions("fac-001", {
      complaintCategoryCode: "PAIN",
      mode: "FULL",
    });

    expect(result.questions).toHaveLength(3);
    expect(result.mode).toBe("FULL");
    expect(mockRepo.findForSelection).toHaveBeenCalledWith("fac-001", "PAIN", "FULL");
  });

  it("RAPID mode returns fewer questions than FULL", async () => {
    const questions = Array.from({ length: 15 }, (_, i) =>
      makeQuestion({ id: `q-${i}`, importanceWeight: 1 - i * 0.05, questionText: `Question ${i}` }),
    );
    vi.mocked(mockRepo.findForSelection).mockResolvedValue(questions);

    const rapidResult = await service.selectQuestions("fac-001", {
      complaintCategoryCode: "PAIN",
      mode: "RAPID",
    });

    vi.mocked(mockRepo.findForSelection).mockResolvedValue(questions);
    const fullResult = await service.selectQuestions("fac-001", {
      complaintCategoryCode: "PAIN",
      mode: "FULL",
    });

    expect(rapidResult.questions.length).toBeLessThan(fullResult.questions.length);
    expect(rapidResult.questions.length).toBeLessThanOrEqual(8);
  });

  it("required questions always included regardless of mode", async () => {
    const questions = [
      makeQuestion({
        id: "req-1",
        isRequired: true,
        importanceWeight: 0.1,
        questionText: "Required question A",
      }),
      makeQuestion({
        id: "req-2",
        isRequired: true,
        importanceWeight: 0.05,
        questionText: "Required question B",
      }),
      ...Array.from({ length: 10 }, (_, i) =>
        makeQuestion({
          id: `opt-${i}`,
          importanceWeight: 0.9 - i * 0.05,
          questionText: `Optional question ${i}`,
        }),
      ),
    ];
    vi.mocked(mockRepo.findForSelection).mockResolvedValue(questions);

    const result = await service.selectQuestions("fac-001", {
      complaintCategoryCode: "PAIN",
      mode: "RAPID",
    });

    const requiredIds = result.questions.filter((q) => q.isRequired).map((q) => q.id);
    expect(requiredIds).toContain("req-1");
    expect(requiredIds).toContain("req-2");
  });

  it("deduplicates questions preferring facility-scoped", async () => {
    const questions = [
      makeQuestion({
        id: "global-1",
        facilityId: null,
        questionText: "Rate your pain level",
        importanceWeight: 0.8,
      }),
      makeQuestion({
        id: "facility-1",
        facilityId: "fac-001",
        questionText: "Rate your pain level",
        importanceWeight: 0.9,
      }),
    ];
    vi.mocked(mockRepo.findForSelection).mockResolvedValue(questions);

    const result = await service.selectQuestions("fac-001", {
      complaintCategoryCode: "PAIN",
      mode: "FULL",
    });

    expect(result.questions).toHaveLength(1);
    expect(result.questions[0]!.id).toBe("facility-1");
  });
});

// ============================
// Governance Tests
// ============================
describe("GovernanceService", () => {
  let service: GovernanceService;
  let mockRepo: IQuestionBankRepository;

  beforeEach(() => {
    mockRepo = buildMockRepo();
    service = new GovernanceService(mockRepo);
  });

  it("approve updates reviewStatus to APPROVED", async () => {
    const pending = makeQuestion({
      id: "q-llm-1",
      isLlmSuggested: true,
      reviewStatus: "PENDING",
    });
    vi.mocked(mockRepo.findById).mockResolvedValue(pending);
    vi.mocked(mockRepo.updateReviewStatus).mockResolvedValue({
      ...pending,
      reviewStatus: "APPROVED",
    });

    const result = await service.reviewQuestion({
      questionId: "q-llm-1",
      decision: "approve",
    });

    expect(result.reviewStatus).toBe("APPROVED");
    expect(mockRepo.updateReviewStatus).toHaveBeenCalledWith("q-llm-1", "APPROVED", undefined);
  });

  it("reject updates reviewStatus to REJECTED with reason", async () => {
    const pending = makeQuestion({
      id: "q-llm-2",
      isLlmSuggested: true,
      reviewStatus: "PENDING",
    });
    vi.mocked(mockRepo.findById).mockResolvedValue(pending);
    vi.mocked(mockRepo.updateReviewStatus).mockResolvedValue({
      ...pending,
      reviewStatus: "REJECTED",
    });

    const result = await service.reviewQuestion({
      questionId: "q-llm-2",
      decision: "reject",
      rejectionReason: "Not clinically relevant",
    });

    expect(result.reviewStatus).toBe("REJECTED");
    expect(mockRepo.updateReviewStatus).toHaveBeenCalledWith(
      "q-llm-2",
      "REJECTED",
      "Not clinically relevant",
    );
  });

  it("rejects review of already-reviewed question", async () => {
    const approved = makeQuestion({
      id: "q-already",
      reviewStatus: "APPROVED",
    });
    vi.mocked(mockRepo.findById).mockResolvedValue(approved);

    await expect(
      service.reviewQuestion({ questionId: "q-already", decision: "approve" }),
    ).rejects.toThrow("already been reviewed");
  });

  it("returns pending LLM suggestions", async () => {
    const pending = [
      makeQuestion({ id: "p-1", isLlmSuggested: true, reviewStatus: "PENDING" }),
      makeQuestion({ id: "p-2", isLlmSuggested: true, reviewStatus: "PENDING" }),
    ];
    vi.mocked(mockRepo.findPendingReview).mockResolvedValue(pending);

    const result = await service.getPendingReview();
    expect(result).toHaveLength(2);
  });
});

// ============================
// QuestionBankService Tests
// ============================
describe("QuestionBankService", () => {
  let service: QuestionBankService;
  let mockRepo: IQuestionBankRepository;

  beforeEach(() => {
    mockRepo = buildMockRepo();
    service = new QuestionBankService(mockRepo);
  });

  it("getById throws NotFoundError for missing question", async () => {
    vi.mocked(mockRepo.findById).mockResolvedValue(null);
    await expect(service.getById("nonexistent")).rejects.toThrow("not found");
  });

  it("version tracking: update deactivates old and creates new version", async () => {
    const existing = makeQuestion({ id: "q-old", version: 2 });
    vi.mocked(mockRepo.findById).mockResolvedValue(existing);
    vi.mocked(mockRepo.create).mockResolvedValue(makeQuestion({ id: "q-new", version: 3 }));

    await service.update("q-old", { questionText: "Updated text" });

    expect(mockRepo.deactivate).toHaveBeenCalledWith("q-old");
    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ questionText: "Updated text" }),
    );
  });

  it("facility fork creates facility-scoped copy", async () => {
    const global = makeQuestion({
      id: "global-q",
      facilityId: null,
      questionText: "Global question",
    });
    vi.mocked(mockRepo.findById).mockResolvedValue(global);
    vi.mocked(mockRepo.create).mockResolvedValue(
      makeQuestion({ id: "forked-q", facilityId: "fac-123" }),
    );

    const result = await service.forkToFacility("global-q", "fac-123");

    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ facilityId: "fac-123" }),
    );
    expect(result.facilityId).toBe("fac-123");
  });

  it("facility scoping: getByFacility passes facilityId to repo", async () => {
    vi.mocked(mockRepo.findByFacility).mockResolvedValue({
      data: [],
      cursor: null,
      hasMore: false,
    });

    await service.getByFacility("fac-001", { limit: 20 });

    expect(mockRepo.findByFacility).toHaveBeenCalledWith("fac-001", { limit: 20 });
  });
});
