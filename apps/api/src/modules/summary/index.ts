/**
 * Summary module Fastify plugin.
 * Wires DI (prisma, llmService -> services -> controller) and registers routes.
 * Depends on LLM module being registered first (for llmService decoration).
 */

import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@careprep/db";
import { SummaryRepository } from "./repositories/summary.repository.js";
import { HandoffBuilderService } from "./services/handoff-builder.service.js";
import { SummaryService } from "./services/summary.service.js";
import { SummaryController } from "./summary.controller.js";
import { buildSummaryRoutes } from "./summary.routes.js";
import type { buildAuthenticatePlugin } from "../../plugins/authenticate.js";
import type { LLMService } from "../llm/services/llm.service.js";
import { ReadinessService } from "../readiness/services/readiness.service.js";
import { globalEventBus } from "../../events/event-bus.js";

export function buildSummaryModule(
  authenticatePlugin: ReturnType<typeof buildAuthenticatePlugin>,
  llmService: LLMService,
): FastifyPluginAsync {
  return async (app) => {
    // --- DI Wiring (ONLY place services are instantiated) ---
    const summaryRepo = new SummaryRepository(prisma);
    const handoffBuilder = new HandoffBuilderService(llmService);
    const readinessService = new ReadinessService(prisma, globalEventBus);
    const summaryService = new SummaryService(summaryRepo, handoffBuilder, prisma, readinessService);
    const controller = new SummaryController(summaryService);

    // Routes
    await app.register(buildSummaryRoutes(controller, authenticatePlugin));
  };
}
