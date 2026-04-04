import type { FastifyPluginAsync } from "fastify";
import type { AuthController } from "./auth.controller.js";
import { authorize } from "../../middleware/rbac.js";
import { UserRole } from "@careprep/db";

export function buildAuthRoutes(
  controller: AuthController,
  authenticate: FastifyPluginAsync,
): FastifyPluginAsync {
  return async (app) => {
    // Public routes (no auth required)
    app.post("/login", (req, reply) => controller.login(req, reply));
    app.post("/refresh", (req, reply) => controller.refresh(req, reply));
    app.post("/mfa/verify", (req, reply) => controller.verifyMfa(req, reply));

    // Authenticated routes
    app.register(async (protectedScope) => {
      await protectedScope.register(authenticate);

      protectedScope.post("/logout", (req, reply) => controller.logout(req, reply));
      protectedScope.post("/mfa/setup", (req, reply) => controller.setupMfa(req, reply));

      // Admin routes
      protectedScope.post(
        "/admin/mfa/reset/:userId",
        {
          preHandler: authorize([UserRole.FACILITY_ADMIN, UserRole.SUPER_ADMIN]),
        },
        (req, reply) => controller.adminResetMfa(req, reply),
      );
    });
  };
}
