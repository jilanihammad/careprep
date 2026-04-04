import type { FastifyRequest, FastifyReply } from "fastify";
import type { IAuditService } from "./interfaces/audit-service.interface.js";
import { AuditAction } from "./types/audit.types.js";
import type { AuditQueryFilters } from "./types/audit.types.js";

export class AuditController {
  constructor(private readonly auditService: IAuditService) {}

  async search(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const q = request.query as Record<string, string | undefined>;

    // Validate action if provided
    if (q.action && !Object.values(AuditAction).includes(q.action as AuditAction)) {
      await reply.status(400).send({
        statusCode: 400,
        error: "Bad Request",
        message: `Invalid audit action: ${q.action}`,
      });
      return;
    }

    const filters: AuditQueryFilters = {
      userId: q.userId,
      action: q.action as AuditAction | undefined,
      entityType: q.entityType,
      entityId: q.entityId,
      startDate: q.startDate ? new Date(q.startDate) : undefined,
      endDate: q.endDate ? new Date(q.endDate) : undefined,
      limit: q.limit ? parseInt(q.limit, 10) : undefined,
      offset: q.offset ? parseInt(q.offset, 10) : undefined,
    };

    // Log the audit log access itself
    await this.auditService.log({
      userId: request.user.sub,
      action: AuditAction.VIEW_AUDIT_LOG,
      entityType: "AuditLog",
      entityId: "search",
      ipAddress: request.ip,
    });

    const result = await this.auditService.query(filters);

    await reply.send({
      data: result.entries,
      total: result.total,
      limit: filters.limit ?? 50,
      offset: filters.offset ?? 0,
    });
  }
}
