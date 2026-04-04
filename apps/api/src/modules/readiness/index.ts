/**
 * Readiness module Fastify plugin.
 * Wires DI (prisma -> service -> controller) and registers routes.
 * Readiness is DETERMINISTIC — no LLM calls.
 */

import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@careprep/db";
import { ReadinessService } from "./services/readiness.service.js";
import { ReadinessController } from "./readiness.controller.js";
import { buildReadinessRoutes } from "./readiness.routes.js";
import { globalEventBus } from "../../events/event-bus.js";
import type { buildAuthenticatePlugin } from "../../plugins/authenticate.js";

export function buildReadinessModule(
  authenticatePlugin: ReturnType<typeof buildAuthenticatePlugin>,
): FastifyPluginAsync {
  return async (app) => {
    // --- DI Wiring (ONLY place services are instantiated) ---
    const readinessService = new ReadinessService(prisma, globalEventBus);
    const controller = new ReadinessController(readinessService);

    // Routes
    await app.register(buildReadinessRoutes(controller, authenticatePlugin));
  };
}
