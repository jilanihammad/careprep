import type { FastifyPluginAsync } from "fastify";
import type { SessionController } from "./session.controller.js";
import { authorize } from "../../middleware/rbac.js";
import { UserRole } from "@careprep/db";

/**
 * Session routes.
 *
 *   POST   /sessions                        — create session
 *   GET    /sessions/:id                    — get by id
 *   PATCH  /sessions/:id                    — update status
 *   POST   /sessions/:id/select-complaint   — select complaint category
 *   POST   /sessions/:id/generate-checklist — generate checklist
 *   POST   /sessions/:id/responses          — capture response
 *   POST   /sessions/:id/extract-responses  — suggest responses from dictated note
 */
export function buildSessionRoutes(
  controller: SessionController,
  authenticatePlugin: FastifyPluginAsync,
): FastifyPluginAsync {
  return async (app) => {
    // All session routes require authentication
    await app.register(authenticatePlugin);

    const nurseAndAbove = authorize([
      UserRole.NURSE,
      UserRole.CHARGE_NURSE,
      UserRole.FACILITY_ADMIN,
      UserRole.SUPER_ADMIN,
    ]);

    app.get("/sessions", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.list(req, reply),
    );

    app.post("/sessions", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.create(req, reply),
    );

    app.get("/sessions/:id", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.getById(req, reply),
    );

    app.patch("/sessions/:id", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.updateStatus(req, reply),
    );

    app.post("/sessions/:id/select-complaint", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.selectComplaint(req, reply),
    );

    app.post("/sessions/:id/generate-checklist", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.generateChecklist(req, reply),
    );

    app.post("/sessions/:id/responses", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.updateResponse(req, reply),
    );

    app.post("/sessions/:id/extract-responses", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.extractResponses(req, reply),
    );
  };
}
