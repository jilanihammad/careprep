import type { FastifyPluginAsync } from "fastify";
import type { AuditController } from "./audit.controller.js";
import { UserRole } from "@careprep/db";
import { authorize } from "../../middleware/rbac.js";

/**
 * Audit search routes — compliance role only.
 * GET /audit/search requires FACILITY_ADMIN or SUPER_ADMIN.
 */
export function buildAuditRoutes(
  controller: AuditController,
  authenticatePlugin: FastifyPluginAsync,
): FastifyPluginAsync {
  return async (app) => {
    // All audit routes require authentication
    await app.register(authenticatePlugin);

    app.get(
      "/search",
      {
        preHandler: authorize([UserRole.FACILITY_ADMIN, UserRole.SUPER_ADMIN]),
      },
      controller.search.bind(controller),
    );
  };
}
