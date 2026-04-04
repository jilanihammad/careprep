import type { QuestionWithMeta, PaginatedResult } from "../types/question-bank.types.js";
import type { QuestionFilterDto } from "../dtos/question-filter.dto.js";
import type { CreateQuestionDto } from "../dtos/create-question.dto.js";
import type { UpdateQuestionDto } from "../dtos/update-question.dto.js";
import type { ReviewStatus, SessionMode } from "@careprep/db";

export interface IQuestionBankRepository {
  findById(id: string): Promise<QuestionWithMeta | null>;

  findByFacility(
    facilityId: string | null,
    filters: QuestionFilterDto,
  ): Promise<PaginatedResult<QuestionWithMeta>>;

  findForSelection(
    facilityId: string,
    category: string,
    mode: SessionMode,
  ): Promise<QuestionWithMeta[]>;

  findPendingReview(): Promise<QuestionWithMeta[]>;

  create(data: CreateQuestionDto & { facilityId?: string | null }): Promise<QuestionWithMeta>;

  update(id: string, data: UpdateQuestionDto & { version: number }): Promise<QuestionWithMeta>;

  deactivate(id: string): Promise<void>;

  updateReviewStatus(id: string, status: ReviewStatus, reason?: string): Promise<QuestionWithMeta>;
}
