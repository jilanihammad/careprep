import type { FastifyReply, FastifyRequest } from "fastify";
import type { PriorityService } from "./priority.service.js";

interface PriorityQuery {
  limit?: string;
  asOf?: string;
  windowHours?: string;
}

export class PriorityController {
  constructor(private readonly priorityService: PriorityService) {}

  async list(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const query = request.query as PriorityQuery;
    const result = await this.priorityService.list({
      facilityId: request.user.fid,
      limit: query.limit ? Number(query.limit) : undefined,
      asOf: query.asOf,
      windowHours: query.windowHours ? Number(query.windowHours) : undefined,
    });
    await reply.send(result);
  }
}
