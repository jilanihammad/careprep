import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@careprep/db";
import { PatientRepository } from "./repositories/patient.repository.js";
import { PatientService } from "./services/patient.service.js";
import { PatientController } from "./patient.controller.js";
import { buildPatientRoutes } from "./patient.routes.js";
import type { buildAuthenticatePlugin } from "../../plugins/authenticate.js";

/**
 * Patient module Fastify plugin.
 * Wires DI (repository -> service -> controller) and registers routes.
 */
export function buildPatientModule(
  authenticatePlugin: ReturnType<typeof buildAuthenticatePlugin>,
): FastifyPluginAsync {
  return async (app) => {
    // --- DI Wiring (ONLY place services are instantiated) ---
    const patientRepo = new PatientRepository(prisma);
    const patientService = new PatientService(patientRepo);
    const controller = new PatientController(patientService);

    // Routes
    await app.register(buildPatientRoutes(controller, authenticatePlugin));
  };
}
