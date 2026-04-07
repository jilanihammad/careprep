import type { FastifyRequest, FastifyReply } from "fastify";
import { ValidationError } from "@careprep/shared";
import type {
  IQuestionBankService,
  IQuestionSelectionService,
  IGovernanceService,
} from "./interfaces/question-bank-service.interface.js";
import { createQuestionSchema } from "./dtos/create-question.dto.js";
import { updateQuestionSchema } from "./dtos/update-question.dto.js";
import { questionFilterSchema } from "./dtos/question-filter.dto.js";
import { reviewDecisionSchema } from "./dtos/review-decision.dto.js";
import { selectionRequestSchema } from "./dtos/selection-request.dto.js";

export interface CategoriesLookup {
  listCategories(): Promise<Array<{ id: string; label: string; code: string }>>;
}

export class QuestionBankController {
  constructor(
    private readonly questionBankService: IQuestionBankService,
    private readonly selectionService: IQuestionSelectionService,
    private readonly governanceService: IGovernanceService,
    private readonly categoriesLookup?: CategoriesLookup,
  ) {}

  /** GET /question-bank/categories */
  async listCategories(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    if (!this.categoriesLookup) {
      await reply.send([]);
      return;
    }
    const categories = await this.categoriesLookup.listCategories();
    await reply.send(categories);
  }

  async getByFacility(req: FastifyRequest, reply: FastifyReply) {
    const params = req.params as { fid?: string };
    const parsed = questionFilterSchema.safeParse(req.query);
    if (!parsed.success) {
      throw new ValidationError("Invalid filter params", parsed.error.format());
    }

    const facilityId = params.fid ?? null;
    const result = await this.questionBankService.getByFacility(facilityId, parsed.data);
    return reply.status(200).send(result);
  }

  async getById(req: FastifyRequest, reply: FastifyReply) {
    const params = req.params as { id?: string };
    if (!params.id) throw new ValidationError("Question ID is required");

    const question = await this.questionBankService.getById(params.id);
    return reply.status(200).send(question);
  }

  async create(req: FastifyRequest, reply: FastifyReply) {
    const parsed = createQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError("Invalid question payload", parsed.error.format());
    }

    const body = req.body as { facilityId?: string };
    const question = await this.questionBankService.create(parsed.data, body.facilityId);
    return reply.status(201).send(question);
  }

  async update(req: FastifyRequest, reply: FastifyReply) {
    const params = req.params as { id?: string };
    if (!params.id) throw new ValidationError("Question ID is required");

    const parsed = updateQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError("Invalid update payload", parsed.error.format());
    }

    const question = await this.questionBankService.update(params.id, parsed.data);
    return reply.status(200).send(question);
  }

  async selectQuestions(req: FastifyRequest, reply: FastifyReply) {
    const parsed = selectionRequestSchema.safeParse(req.query);
    if (!parsed.success) {
      throw new ValidationError("Invalid selection params", parsed.error.format());
    }

    const user = req.user;
    const result = await this.selectionService.selectQuestions(user.fid, parsed.data);
    return reply.status(200).send(result);
  }

  async getPendingReview(_req: FastifyRequest, reply: FastifyReply) {
    const items = await this.governanceService.getPendingReview();
    return reply.status(200).send(items);
  }

  async reviewQuestion(req: FastifyRequest, reply: FastifyReply) {
    const parsed = reviewDecisionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError("Invalid review decision", parsed.error.format());
    }

    const result = await this.governanceService.reviewQuestion(parsed.data);
    return reply.status(200).send(result);
  }

  async forkToFacility(req: FastifyRequest, reply: FastifyReply) {
    const params = req.params as { id?: string };
    if (!params.id) throw new ValidationError("Question ID is required");

    const user = req.user;
    const question = await this.questionBankService.forkToFacility(params.id, user.fid);
    return reply.status(201).send(question);
  }
}
