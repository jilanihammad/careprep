import type { FastifyPluginAsync } from "fastify";
import type { PatientController } from "./patient.controller.js";
import { authorize } from "../../middleware/rbac.js";
import { UserRole } from "@careprep/db";

/**
 * Patient routes.
 *
 * Facility-scoped:
 *   GET  /facilities/:facilityId/patients          — list with cursor pagination
 *   GET  /facilities/:facilityId/patients/search    — fuzzy name / exact room+MRN
 *   POST /facilities/:facilityId/patients           — create
 *   POST /facilities/:facilityId/patients/bulk      — bulk create (max 50)
 *
 * Patient-scoped (facilityId from JWT fid):
 *   GET    /patients/:id          — get by id
 *   GET    /patients/:id/context  — demographics + EHR placeholders
 *   PATCH  /patients/:id          — update
 *   DELETE /patients/:id          — soft-delete
 */
export function buildPatientRoutes(
  controller: PatientController,
  authenticatePlugin: FastifyPluginAsync,
): FastifyPluginAsync {
  return async (app) => {
    // All patient routes require authentication
    await app.register(authenticatePlugin);

    const nurseAndAbove = authorize([
      UserRole.NURSE,
      UserRole.CHARGE_NURSE,
      UserRole.FACILITY_ADMIN,
      UserRole.SUPER_ADMIN,
    ]);

    const adminOnly = authorize([UserRole.FACILITY_ADMIN, UserRole.SUPER_ADMIN]);

    // --- Facility-scoped routes ---
    app.get("/facilities/:facilityId/patients", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.list(req, reply),
    );

    app.get(
      "/facilities/:facilityId/patients/search",
      { preHandler: nurseAndAbove },
      (req, reply) => controller.search(req, reply),
    );

    app.post("/facilities/:facilityId/patients", { preHandler: adminOnly }, (req, reply) =>
      controller.create(req, reply),
    );

    app.post("/facilities/:facilityId/patients/bulk", { preHandler: adminOnly }, (req, reply) =>
      controller.bulkCreate(req, reply),
    );

    // --- Patient-scoped routes ---
    app.get("/patients/:id", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.getById(req, reply),
    );

    app.get("/patients/:id/context", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.getContext(req, reply),
    );

    app.patch("/patients/:id", { preHandler: adminOnly }, (req, reply) =>
      controller.update(req, reply),
    );

    app.delete("/patients/:id", { preHandler: adminOnly }, (req, reply) =>
      controller.remove(req, reply),
    );
  };
}
