import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@careprep/db";
import type { buildAuthenticatePlugin } from "../../plugins/authenticate.js";
import { TaskService } from "./task.service.js";
import { TaskController } from "./task.controller.js";
import { buildTaskRoutes } from "./task.routes.js";

export function buildTaskModule(
  authenticatePlugin: ReturnType<typeof buildAuthenticatePlugin>,
): FastifyPluginAsync {
  return async (app) => {
    const service = new TaskService(prisma);
    const controller = new TaskController(service);
    await app.register(buildTaskRoutes(controller, authenticatePlugin));
  };
}
