import type { FastifyRequest, FastifyReply } from "fastify";
import { ValidationError } from "@careprep/shared";
import type { IAnalyticsService } from "./interfaces/analytics-service.interface.js";
import { analyticsQuerySchema } from "./dtos/analytics-query.dto.js";

/**
 * Analytics controller.
 *
 * IMPORTANT: facilityId always comes from JWT (request.user.fid) — never from
 * client params. The route :id param exists for URL namespacing only.
 * RBAC middleware verifies the user has access to the facility.
 */
export class AnalyticsController {
  constructor(private readonly analyticsService: IAnalyticsService) {}

  /** GET /facilities/:id/analytics */
  async query(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const facilityId = request.user.fid; // IDOR prevention

    const parsed = analyticsQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      throw new ValidationError("Invalid analytics query", parsed.error.flatten());
    }

    const result = await this.analyticsService.query({
      facilityId,
      from: parsed.data.from,
      to: parsed.data.to,
      granularity: parsed.data.granularity,
      shift: parsed.data.shift,
      complaintCategoryId: parsed.data.complaint_category_id,
      nurseId: parsed.data.nurse_id,
    });

    await reply.send({ data: result });
  }

  /** GET /facilities/:id/analytics/export */
  async exportCsv(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const facilityId = request.user.fid; // IDOR prevention

    const parsed = analyticsQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      throw new ValidationError("Invalid analytics query", parsed.error.flatten());
    }

    const csv = await this.analyticsService.exportCsv({
      facilityId,
      from: parsed.data.from,
      to: parsed.data.to,
      granularity: parsed.data.granularity,
      shift: parsed.data.shift,
      complaintCategoryId: parsed.data.complaint_category_id,
      nurseId: parsed.data.nurse_id,
    });

    const fromStr = parsed.data.from.toISOString().slice(0, 10);
    const toStr = parsed.data.to.toISOString().slice(0, 10);
    const filename = `analytics-${fromStr}-to-${toStr}.csv`;

    await reply
      .header("Content-Type", "text/csv")
      .header("Content-Disposition", `attachment; filename=${filename}`)
      .send(csv);
  }

  /** GET /facilities/:id/analytics/unresolved-risk */
  async unresolvedRisk(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const facilityId = request.user.fid;
    const parsed = analyticsQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      throw new ValidationError("Invalid unresolved risk query", parsed.error.flatten());
    }

    const query = request.query as { limit?: string };
    if (!this.analyticsService.unresolvedRisk) {
      throw new ValidationError("Unresolved risk analytics are not configured");
    }
    const result = await this.analyticsService.unresolvedRisk({
      facilityId,
      from: parsed.data.from,
      to: parsed.data.to,
      limit: query.limit ? Number(query.limit) : 5,
    });

    await reply.send(result);
  }
}
