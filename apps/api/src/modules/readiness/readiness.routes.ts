/**
 * Readiness routes.
 *   GET  /sessions/:id/readiness          — evaluate readiness
 *   POST /sessions/:id/readiness/override — nurse override (break-the-glass)
 */

import type { FastifyPluginAsync } from "fastify";
import type { ReadinessController } from "./readiness.controller.js";
import { authorize } from "../../middleware/rbac.js";
import { UserRole } from "@careprep/db";

export function buildReadinessRoutes(
  controller: ReadinessController,
  authenticatePlugin: FastifyPluginAsync,
): FastifyPluginAsync {
  return async (app) => {
    await app.register(authenticatePlugin);

    const nurseAndAbove = authorize([
      UserRole.NURSE,
      UserRole.CHARGE_NURSE,
      UserRole.FACILITY_ADMIN,
      UserRole.SUPER_ADMIN,
    ]);

    app.get("/sessions/:id/readiness", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.evaluate(req, reply),
    );

    app.post("/sessions/:id/readiness/override", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.override(req, reply),
    );
  };
}
