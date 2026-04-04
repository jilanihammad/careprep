import type { AnswerType, ReviewStatus, SessionMode } from "@careprep/db";

export interface QuestionWithMeta {
  id: string;
  facilityId: string | null;
  category: string;
  questionText: string;
  answerType: AnswerType;
  units: string | null;
  importanceWeight: number;
  applicableModes: SessionMode[];
  isRequired: boolean;
  isActive: boolean;
  isLlmSuggested: boolean;
  reviewStatus: ReviewStatus;
  version: number;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SelectionResult {
  questions: QuestionWithMeta[];
  mode: SessionMode;
  totalAvailable: number;
}

export interface PaginatedResult<T> {
  data: T[];
  cursor: string | null;
  hasMore: boolean;
}
