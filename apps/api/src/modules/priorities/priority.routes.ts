import type { FastifyPluginAsync } from "fastify";
import { UserRole } from "@careprep/db";
import { authorize } from "../../middleware/rbac.js";
import type { PriorityController } from "./priority.controller.js";

export function buildPriorityRoutes(
  controller: PriorityController,
  authenticatePlugin: FastifyPluginAsync,
): FastifyPluginAsync {
  return async (app) => {
    await app.register(authenticatePlugin);
    const clinicianRoles = authorize([
      UserRole.NURSE,
      UserRole.CHARGE_NURSE,
      UserRole.FACILITY_ADMIN,
      UserRole.SUPER_ADMIN,
    ]);

    app.get("/priorities", { preHandler: clinicianRoles }, (req, reply) =>
      controller.list(req, reply),
    );
  };
}
