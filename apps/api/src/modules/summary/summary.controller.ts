/**
 * Summary controller — handles HTTP request/response for summary generation.
 */

import type { FastifyRequest, FastifyReply } from "fastify";
import { ValidationError } from "@careprep/shared";
import type { ISummaryService } from "./interfaces/summary-service.interface.js";
import { generateSummarySchema } from "./dtos/generate-summary.dto.js";

type SessionParams = { id: string };

export class SummaryController {
  constructor(private readonly summaryService: ISummaryService) {}

  /** POST /sessions/:id/generate-summary */
  async generate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;

    const parsed = generateSummarySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      throw new ValidationError("Invalid summary request", parsed.error.flatten());
    }

    const result = await this.summaryService.generate({
      sessionId: id,
      userId: request.user.sub,
      nurseRecommendation: parsed.data.nurseRecommendation,
    });
    await reply.status(201).send({ data: result });
  }

  /** GET /sessions/:id/summary?version=latest|all|{n} */
  async getSummary(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    const query = request.query as { version?: string };

    if (query.version) {
      const version =
        query.version === "latest" || query.version === "all"
          ? query.version
          : Number(query.version);
      if (typeof version === "number" && (isNaN(version) || version < 1)) {
        throw new ValidationError("version must be 'latest', 'all', or a positive integer");
      }
      const result = await this.summaryService.getByVersion(id, version);
      await reply.send({ data: result });
      return;
    }

    const result = await this.summaryService.getBySessionId(id);
    await reply.send({ data: result });
  }

  /** GET /sessions/:id/handoff */
  async getHandoff(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    const result = await this.summaryService.getHandoff(id);
    await reply.send({ data: result });
  }
}
