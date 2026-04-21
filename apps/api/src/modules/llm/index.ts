/**
 * LLM module Fastify plugin.
 * Wires adapters, safety filter, fallback service, and orchestrator.
 *
 * Wrapped with fastify-plugin to break encapsulation so the decoration
 * propagates to sibling and child scopes (e.g. session, summary modules).
 */

import type { FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";
import { loadLLMConfig } from "./config/llm.config.js";
import { SafetyService } from "./services/safety.service.js";
import { FallbackService } from "./services/fallback.service.js";
import { LLMService } from "./services/llm.service.js";
const llmModulePlugin: FastifyPluginAsync = async (app) => {
  const config = loadLLMConfig();

  // --- DI Wiring ---
  const safetyService = new SafetyService();
  const fallbackService = new FallbackService({
    failureThreshold: config.circuitBreaker.failureThreshold,
    cooldownMs: config.circuitBreaker.cooldownMs,
  });
  const llmService = new LLMService(config, safetyService, fallbackService);

  // Decorate Fastify instance for downstream route access
  app.decorate("llmService", llmService);
  app.decorate("safetyService", safetyService);

  app.log.info(
    `LLM module loaded: provider=${config.activeProvider}, fallback=[${config.fallbackOrder.join(",")}]`,
  );
  for (const warning of config.warnings) {
    app.log.warn(warning);
  }
};

export const llmModule = fp(llmModulePlugin, { name: "llm-module" });

// Re-export new services for direct usage
export { LLMCacheService } from "./services/llm-cache.service.js";
export { RateLimiterService } from "./services/rate-limiter.service.js";

// Fastify type augmentation
declare module "fastify" {
  interface FastifyInstance {
    llmService: LLMService;
    safetyService: SafetyService;
  }
}
