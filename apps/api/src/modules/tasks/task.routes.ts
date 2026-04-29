import type { FastifyPluginAsync } from "fastify";
import { UserRole } from "@careprep/db";
import { authorize } from "../../middleware/rbac.js";
import type { TaskController } from "./task.controller.js";

export function buildTaskRoutes(
  controller: TaskController,
  authenticatePlugin: FastifyPluginAsync,
): FastifyPluginAsync {
  return async (app) => {
    await app.register(authenticatePlugin);

    const nurseAndAbove = authorize([
      UserRole.NURSE,
      UserRole.CHARGE_NURSE,
      UserRole.FACILITY_ADMIN,
      UserRole.SUPER_ADMIN,
    ]);

    app.get("/tasks", { preHandler: nurseAndAbove }, (req, reply) => controller.list(req, reply));
    app.post("/tasks", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.create(req, reply),
    );
    app.patch("/tasks/:id", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.update(req, reply),
    );
    app.post("/tasks/:id/complete", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.complete(req, reply),
    );
    app.post("/tasks/:id/cancel", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.cancel(req, reply),
    );
    app.get("/sessions/:id/task-suggestions", { preHandler: nurseAndAbove }, (req, reply) =>
      controller.suggestions(req, reply),
    );
  };
}
