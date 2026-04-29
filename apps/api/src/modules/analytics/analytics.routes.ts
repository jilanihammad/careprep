import type { FastifyPluginAsync } from "fastify";
import type { AnalyticsController } from "./analytics.controller.js";
import { UserRole } from "@careprep/db";
import { authorize } from "../../middleware/rbac.js";

/**
 * Analytics routes.
 *
 *   GET /facilities/:id/analytics        — query analytics
 *   GET /facilities/:id/analytics/unresolved-risk — current operational gaps
 *   GET /facilities/:id/analytics/export  — CSV export
 *
 * Requires CHARGE_NURSE or above (facility leadership).
 */
export function buildAnalyticsRoutes(
  controller: AnalyticsController,
  authenticatePlugin: FastifyPluginAsync,
): FastifyPluginAsync {
  return async (app) => {
    await app.register(authenticatePlugin);

    const leadershipRoles = authorize([
      UserRole.CHARGE_NURSE,
      UserRole.FACILITY_ADMIN,
      UserRole.SUPER_ADMIN,
    ]);

    app.get("/facilities/:id/analytics", { preHandler: leadershipRoles }, (req, reply) =>
      controller.query(req, reply),
    );

    app.get("/facilities/:id/analytics/unresolved-risk", { preHandler: leadershipRoles }, (req, reply) =>
      controller.unresolvedRisk(req, reply),
    );

    app.get("/facilities/:id/analytics/export", { preHandler: leadershipRoles }, (req, reply) =>
      controller.exportCsv(req, reply),
    );
  };
}
