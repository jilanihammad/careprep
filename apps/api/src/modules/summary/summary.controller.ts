/**
 * Summary controller — handles HTTP request/response for summary generation.
 */

import type { FastifyRequest, FastifyReply } from "fastify";
import { ValidationError } from "@careprep/shared";
import type { ISummaryService } from "./interfaces/summary-service.interface.js";
import {
  generateSummarySchema,
  updateRecommendationSchema,
  updateProviderResponseSchema,
} from "./dtos/generate-summary.dto.js";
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
        facilityId: request.user.fid,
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

  /** GET /sessions/:id/summary */
  async getSummary(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    const result = await this.summaryService.getBySessionId(id, request.user.fid);
    await reply.send(result);
  }

  /** PUT /sessions/:id/summary/recommendation */
  async updateRecommendation(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    const parsed = updateRecommendationSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      throw new ValidationError("Invalid clinician recommendation", parsed.error.flatten());
    }

    const result = await this.summaryService.updateRecommendation(
      id,
      parsed.data.nurseRecommendation,
      request.user.fid,
    );
    await reply.send(result);
  }

  /** PUT /sessions/:id/summary/provider-response */
  async updateProviderResponse(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    const parsed = updateProviderResponseSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      throw new ValidationError("Invalid provider response", parsed.error.flatten());
    }

    const result = await this.summaryService.updateProviderResponse(
      id,
      request.user.fid,
      request.user.sub,
      parsed.data.providerResponse,
    );
    await reply.send(result);
  }

  /** GET /sessions/:id/handoff */
  async getHandoff(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    const result = await this.summaryService.getHandoff(id, request.user.fid);
    await reply.send(result);
  }
}
