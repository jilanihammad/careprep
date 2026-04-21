/**
 * Summary controller — handles HTTP request/response for summary generation.
 */

import type { FastifyRequest, FastifyReply } from "fastify";
import { ValidationError } from "@careprep/shared";
import type { ISummaryService } from "./interfaces/summary-service.interface.js";
import { generateSummarySchema } from "./dtos/generate-summary.dto.js";
import { SummaryGuardrailBlockedError } from "./services/summary.service.js";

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

    try {
      const result = await this.summaryService.generate({
        sessionId: id,
        userId: request.user.sub,
        nurseRecommendation: parsed.data.nurseRecommendation,
      });
      await reply.status(201).send(result);
    } catch (error) {
      if (error instanceof SummaryGuardrailBlockedError) {
        await reply.status(409).send({
          message: "Summary generation blocked by deterministic guardrails.",
          guardrails: error.guardrails,
        });
        return;
      }
      throw error;
    }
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
      await reply.send(result);
      return;
    }

    const result = await this.summaryService.getBySessionId(id);
    await reply.send(result);
  }

  /** GET /sessions/:id/handoff */
  async getHandoff(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    const result = await this.summaryService.getHandoff(id);
    await reply.send(result);
  }
}
