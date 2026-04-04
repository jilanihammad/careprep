import { NotFoundError, ValidationError } from "@careprep/shared";
import type { IQuestionBankRepository } from "../interfaces/question-bank-repository.interface.js";
import type { IGovernanceService } from "../interfaces/question-bank-service.interface.js";
import type { QuestionWithMeta } from "../types/question-bank.types.js";
import type { ReviewDecisionDto } from "../dtos/review-decision.dto.js";

export class GovernanceService implements IGovernanceService {
  constructor(private readonly repo: IQuestionBankRepository) {}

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

    return this.repo.updateReviewStatus(decision.questionId, newStatus, decision.rejectionReason);
  }
}
