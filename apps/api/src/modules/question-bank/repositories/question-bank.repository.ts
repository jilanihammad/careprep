import type { PrismaClient, ReviewStatus, SessionMode } from "@careprep/db";
import type { IQuestionBankRepository } from "../interfaces/question-bank-repository.interface.js";
import type { QuestionWithMeta, PaginatedResult } from "../types/question-bank.types.js";
import type { QuestionFilterDto } from "../dtos/question-filter.dto.js";
import type { CreateQuestionDto } from "../dtos/create-question.dto.js";
import type { UpdateQuestionDto } from "../dtos/update-question.dto.js";

export class QuestionBankRepository implements IQuestionBankRepository {
  constructor(private readonly db: PrismaClient) {}

  async findById(id: string): Promise<QuestionWithMeta | null> {
    return this.db.questionBankItem.findUnique({ where: { id } });
  }

  async findByFacility(
    facilityId: string | null,
    filters: QuestionFilterDto,
  ): Promise<PaginatedResult<QuestionWithMeta>> {
    const where = this.buildWhere(facilityId, filters);
    const take = filters.limit + 1;

    const items = await this.db.questionBankItem.findMany({
      where: { ...where, ...(filters.cursor ? { id: { gt: filters.cursor } } : {}) },
      orderBy: { importanceWeight: "desc" },
      take,
    });

    const limit = filters.limit;
    const hasMore = items.length > limit;
    const data = hasMore ? items.slice(0, limit) : items;
    const lastItem = data[data.length - 1];
    const cursor = hasMore && lastItem ? lastItem.id : null;

    return { data, cursor, hasMore };
  }

  async findForSelection(
    facilityId: string,
    category: string,
    mode: SessionMode,
  ): Promise<QuestionWithMeta[]> {
    return this.db.questionBankItem.findMany({
      where: {
        category,
        isActive: true,
        reviewStatus: "APPROVED",
        applicableModes: { has: mode },
        OR: [{ facilityId }, { facilityId: null }],
      },
      orderBy: { importanceWeight: "desc" },
    });
  }

  async findPendingReview(): Promise<QuestionWithMeta[]> {
    return this.db.questionBankItem.findMany({
      where: { isLlmSuggested: true, reviewStatus: "PENDING" },
      orderBy: { createdAt: "desc" },
    });
  }

  async create(
    data: CreateQuestionDto & { facilityId?: string | null },
  ): Promise<QuestionWithMeta> {
    return this.db.questionBankItem.create({
      data: {
        questionText: data.questionText,
        answerType: data.answerType,
        category: data.category,
        importanceWeight: data.importanceWeight,
        applicableModes: data.applicableModes,
        units: data.units ?? null,
        isRequired: data.isRequired,
        isLlmSuggested: data.isLlmSuggested,
        reviewStatus: data.isLlmSuggested ? "PENDING" : "APPROVED",
        facilityId: data.facilityId ?? null,
      },
    });
  }

  async update(
    id: string,
    data: UpdateQuestionDto & { version: number },
  ): Promise<QuestionWithMeta> {
    return this.db.questionBankItem.update({
      where: { id },
      data: {
        ...(data.questionText !== undefined && { questionText: data.questionText }),
        ...(data.answerType !== undefined && { answerType: data.answerType }),
        ...(data.importanceWeight !== undefined && { importanceWeight: data.importanceWeight }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
        ...(data.isRequired !== undefined && { isRequired: data.isRequired }),
        ...(data.applicableModes !== undefined && { applicableModes: data.applicableModes }),
        ...(data.units !== undefined && { units: data.units }),
        version: data.version,
      },
    });
  }

  async deactivate(id: string): Promise<void> {
    await this.db.questionBankItem.update({
      where: { id },
      data: { isActive: false },
    });
  }

  async updateReviewStatus(id: string, status: ReviewStatus): Promise<QuestionWithMeta> {
    return this.db.questionBankItem.update({
      where: { id },
      data: { reviewStatus: status },
    });
  }

  private buildWhere(facilityId: string | null, filters: QuestionFilterDto) {
    return {
      ...(facilityId !== null
        ? { OR: [{ facilityId }, { facilityId: null }] }
        : { facilityId: null }),
      ...(filters.category && { category: filters.category }),
      ...(filters.mode && { applicableModes: { has: filters.mode as SessionMode } }),
      ...(filters.status && { reviewStatus: filters.status as ReviewStatus }),
    };
  }
}
