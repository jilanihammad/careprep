import { NotFoundError } from "@careprep/shared";
import type { IQuestionBankRepository } from "../interfaces/question-bank-repository.interface.js";
import type { IQuestionBankService } from "../interfaces/question-bank-service.interface.js";
import type { QuestionWithMeta, PaginatedResult } from "../types/question-bank.types.js";
import type { CreateQuestionDto } from "../dtos/create-question.dto.js";
import type { UpdateQuestionDto } from "../dtos/update-question.dto.js";
import type { QuestionFilterDto } from "../dtos/question-filter.dto.js";
import type { GlobalEventBus } from "../../../events/event-bus.js";

export class QuestionBankService implements IQuestionBankService {
  constructor(
    private readonly repo: IQuestionBankRepository,
    private readonly eventBus?: GlobalEventBus,
  ) {}

  async getById(id: string): Promise<QuestionWithMeta> {
    const question = await this.repo.findById(id);
    if (!question) {
      throw new NotFoundError("QuestionBankItem", id);
    }
    return question;
  }

  async getByFacility(
    facilityId: string | null,
    filters: QuestionFilterDto,
  ): Promise<PaginatedResult<QuestionWithMeta>> {
    return this.repo.findByFacility(facilityId, filters);
  }

  async create(data: CreateQuestionDto, facilityId?: string | null): Promise<QuestionWithMeta> {
    const question = await this.repo.create({ ...data, facilityId: facilityId ?? null });
    this.eventBus?.emitDomainEvent({
      type: "QUESTION_CREATE",
      userId: question.createdBy ?? "system",
      questionId: question.id,
      category: question.category,
      facilityId: question.facilityId,
      timestamp: new Date(),
    });
    return question;
  }

  async update(id: string, data: UpdateQuestionDto): Promise<QuestionWithMeta> {
    const existing = await this.repo.findById(id);
    if (!existing) {
      throw new NotFoundError("QuestionBankItem", id);
    }

    // Version tracking: deactivate old, create new version
    await this.repo.deactivate(id);

    const updated = await this.repo.create({
      questionText: data.questionText ?? existing.questionText,
      answerType: (data.answerType ?? existing.answerType) as CreateQuestionDto["answerType"],
      category: existing.category,
      importanceWeight: data.importanceWeight ?? existing.importanceWeight,
      applicableModes: (data.applicableModes ??
        existing.applicableModes) as CreateQuestionDto["applicableModes"],
      isRequired: data.isRequired ?? existing.isRequired,
      isLlmSuggested: existing.isLlmSuggested,
      units: data.units ?? existing.units ?? undefined,
      facilityId: existing.facilityId,
    });
    this.eventBus?.emitDomainEvent({
      type: "QUESTION_UPDATE",
      userId: updated.createdBy ?? "system",
      questionId: updated.id,
      previousId: id,
      timestamp: new Date(),
    });
    return updated;
  }

  async forkToFacility(globalQuestionId: string, facilityId: string): Promise<QuestionWithMeta> {
    const global = await this.repo.findById(globalQuestionId);
    if (!global) {
      throw new NotFoundError("QuestionBankItem", globalQuestionId);
    }

    const forked = await this.repo.create({
      questionText: global.questionText,
      answerType: global.answerType as CreateQuestionDto["answerType"],
      category: global.category,
      importanceWeight: global.importanceWeight,
      applicableModes: global.applicableModes as CreateQuestionDto["applicableModes"],
      isRequired: global.isRequired,
      isLlmSuggested: false,
      units: global.units ?? undefined,
      facilityId,
    });
    this.eventBus?.emitDomainEvent({
      type: "QUESTION_FORK",
      userId: forked.createdBy ?? "system",
      sourceQuestionId: globalQuestionId,
      newQuestionId: forked.id,
      facilityId,
      timestamp: new Date(),
    });
    return forked;
  }
}
