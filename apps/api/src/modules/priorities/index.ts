import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@careprep/db";
import type { buildAuthenticatePlugin } from "../../plugins/authenticate.js";
import { PriorityService } from "./priority.service.js";
import { PriorityController } from "./priority.controller.js";
import { buildPriorityRoutes } from "./priority.routes.js";

export function buildPriorityModule(
  authenticatePlugin: ReturnType<typeof buildAuthenticatePlugin>,
): FastifyPluginAsync {
  return async (app) => {
    const service = new PriorityService(prisma);
    const controller = new PriorityController(service);
    await app.register(buildPriorityRoutes(controller, authenticatePlugin));
  };
}
