import { NotFoundError, ValidationError } from "@careprep/shared";
import type { IQuestionBankRepository } from "../interfaces/question-bank-repository.interface.js";
import type { IGovernanceService } from "../interfaces/question-bank-service.interface.js";
import type { QuestionWithMeta } from "../types/question-bank.types.js";
import type { ReviewDecisionDto } from "../dtos/review-decision.dto.js";
import type { GlobalEventBus } from "../../../events/event-bus.js";

export class GovernanceService implements IGovernanceService {
  constructor(
    private readonly repo: IQuestionBankRepository,
    private readonly eventBus?: GlobalEventBus,
  ) {}

  async getPendingReview(): Promise<QuestionWithMeta[]> {
    return this.repo.findPendingReview();
  }

  async reviewQuestion(decision: ReviewDecisionDto): Promise<QuestionWithMeta> {
    const question = await this.repo.findById(decision.questionId);
    if (!question) {
      throw new NotFoundError("QuestionBankItem", decision.questionId);
    }

    if (question.reviewStatus !== "PENDING") {
      throw new ValidationError(
        `Question has already been reviewed (status: ${question.reviewStatus})`,
      );
    }

    const newStatus = decision.decision === "approve" ? "APPROVED" : "REJECTED";

    const result = await this.repo.updateReviewStatus(
      decision.questionId,
      newStatus,
      decision.rejectionReason,
    );

    // Emit review event — rejection reason is persisted in the audit log via
    // the event payload's detailsJson (Fix 3: no schema migration needed)
    this.eventBus?.emitDomainEvent({
      type: "QUESTION_REVIEW",
      userId: "system",
      questionId: decision.questionId,
      decision: decision.decision,
      ...(decision.rejectionReason ? { rejectionReason: decision.rejectionReason } : {}),
      timestamp: new Date(),
    });

    return result;
  }
}
