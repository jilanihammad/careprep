import type { FastifyPluginAsync } from "fastify";
import { createEHRAdapter } from "./adapters/adapter.factory.js";
import { EHRCacheService } from "./services/ehr-cache.service.js";
import { EHRService } from "./services/ehr.service.js";

/**
 * EHR Integration module — Fastify plugin.
 * No routes: this is an internal service consumed by other modules.
 * Decorates the Fastify instance with `ehrService`.
 */
export const ehrModule: FastifyPluginAsync = async (app) => {
  // --- DI Wiring (only place that touches concrete classes) ---
  const adapter = createEHRAdapter();
  const cache = new EHRCacheService();
  const ehrService = new EHRService(adapter, cache);

  // Decorate so other modules (e.g. patient) can access ehrService
  app.decorate("ehrService", ehrService);

  app.log.info("EHR module registered (adapter: %s)", process.env.EHR_ADAPTER ?? "mock");
};

// Fastify type augmentation
declare module "fastify" {
  interface FastifyInstance {
    ehrService: EHRService;
  }
}
