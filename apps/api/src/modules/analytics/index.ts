import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@careprep/db";
import { AnalyticsRepository } from "./repositories/analytics.repository.js";
import { AnalyticsService } from "./services/analytics.service.js";
import { TelemetryWriterService } from "./services/telemetry-writer.service.js";
import { AnalyticsController } from "./analytics.controller.js";
import { buildAnalyticsRoutes } from "./analytics.routes.js";
import type { buildAuthenticatePlugin } from "../../plugins/authenticate.js";

/**
 * Analytics & Telemetry module Fastify plugin.
 * Wires DI (repository -> telemetry writer -> service -> controller) and registers routes.
 *
 * Telemetry writer starts on plugin registration and flushes on app close.
 */
export function buildAnalyticsModule(
  authenticatePlugin: ReturnType<typeof buildAuthenticatePlugin>,
): FastifyPluginAsync {
  return async (app) => {
    // --- DI Wiring ---
    const analyticsRepo = new AnalyticsRepository(prisma);
    const telemetryWriter = new TelemetryWriterService(analyticsRepo, app.log);

    // Start the telemetry flush timer
    telemetryWriter.start();

    // Graceful shutdown: flush remaining telemetry on app close
    app.addHook("onClose", async () => {
      await telemetryWriter.stop();
    });

    const analyticsService = new AnalyticsService(analyticsRepo, telemetryWriter, prisma);
    const controller = new AnalyticsController(analyticsService);

    // Decorate so other modules can emit telemetry events
    app.decorate("analyticsService", analyticsService);

    // Routes
    await app.register(buildAnalyticsRoutes(controller, authenticatePlugin));
  };
}

// Fastify type augmentation
declare module "fastify" {
  interface FastifyInstance {
    analyticsService: AnalyticsService;
  }
}
