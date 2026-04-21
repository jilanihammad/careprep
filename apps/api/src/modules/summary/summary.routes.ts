/**
 * Summary routes.
 *   POST /sessions/:id/generate-summary — trigger summary + handoff generation
 *   GET  /sessions/:id/summary          — get current summary
 *   PUT  /sessions/:id/summary/recommendation — update clinician recommendation
 *   GET  /sessions/:id/handoff          — get SBAR handoff
 */

import type { FastifyPluginAsync } from "fastify";
import type { SummaryController } from "./summary.controller.js";
import { authorize } from "../../middleware/rbac.js";
import { UserRole } from "@careprep/db";

export function buildSummaryRoutes(
  controller: SummaryController,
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

    app.post("/sessions/:id/generate-summary", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.generate(req, reply),
    );

    app.get("/sessions/:id/summary", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.getSummary(req, reply),
    );

    app.put("/sessions/:id/summary/recommendation", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.updateRecommendation(req, reply),
    );

    app.get("/sessions/:id/handoff", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.getHandoff(req, reply),
    );
  };
}
