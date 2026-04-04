import type {
  QuestionWithMeta,
  SelectionResult,
  PaginatedResult,
} from "../types/question-bank.types.js";
import type { CreateQuestionDto } from "../dtos/create-question.dto.js";
import type { UpdateQuestionDto } from "../dtos/update-question.dto.js";
import type { QuestionFilterDto } from "../dtos/question-filter.dto.js";
import type { ReviewDecisionDto } from "../dtos/review-decision.dto.js";
import type { SelectionRequestDto } from "../dtos/selection-request.dto.js";

export interface IQuestionBankService {
  getById(id: string): Promise<QuestionWithMeta>;

  getByFacility(
    facilityId: string | null,
    filters: QuestionFilterDto,
  ): Promise<PaginatedResult<QuestionWithMeta>>;

  create(data: CreateQuestionDto, facilityId?: string | null): Promise<QuestionWithMeta>;

  update(id: string, data: UpdateQuestionDto): Promise<QuestionWithMeta>;

  forkToFacility(globalQuestionId: string, facilityId: string): Promise<QuestionWithMeta>;
}

export interface IQuestionSelectionService {
  selectQuestions(facilityId: string, request: SelectionRequestDto): Promise<SelectionResult>;
}

export interface IGovernanceService {
  getPendingReview(): Promise<QuestionWithMeta[]>;
  reviewQuestion(decision: ReviewDecisionDto): Promise<QuestionWithMeta>;
}
