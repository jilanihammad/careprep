/**
 * Readiness controller — handles HTTP request/response for readiness evaluation.
 */

import type { FastifyRequest, FastifyReply } from "fastify";
import { ValidationError } from "@careprep/shared";
import type { IReadinessService } from "./interfaces/readiness-service.interface.js";

type SessionParams = { id: string };
type OverrideBody = { reason: string };

export class ReadinessController {
  constructor(private readonly readinessService: IReadinessService) {}

  /** GET /sessions/:id/readiness */
  async evaluate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    const result = await this.readinessService.evaluate(id);
    await reply.send({ data: result });
  }

  /** POST /sessions/:id/readiness/override */
  async override(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    const body = request.body as OverrideBody | undefined;

    if (!body?.reason || body.reason.trim().length === 0) {
      throw new ValidationError("Override reason is required");
    }

    const result = await this.readinessService.override(id, {
      userId: request.user.sub,
      userName: request.user.sub, // Name resolved from JWT sub
      reason: body.reason.trim(),
    });
    await reply.send({ data: result });
  }
}
