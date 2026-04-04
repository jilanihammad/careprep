import type { FastifyPluginAsync } from "fastify";
import type { BillingController } from "./billing.controller.js";
import { UserRole } from "@careprep/db";
import { authorize } from "../../middleware/rbac.js";

declare module "fastify" {
  interface FastifyContextConfig {
    rawBody?: boolean;
  }
}

/**
 * Billing routes.
 * - POST /billing/checkout — Authenticated, FACILITY_ADMIN+
 * - POST /billing/portal — Authenticated, FACILITY_ADMIN+
 * - POST /billing/webhook — Public (verified via Stripe signature, not JWT)
 */
export function buildBillingRoutes(
  controller: BillingController,
  authenticatePlugin: FastifyPluginAsync,
): FastifyPluginAsync {
  return async (app) => {
    // Authenticated billing management routes
    await app.register(async (authenticated) => {
      await authenticated.register(authenticatePlugin);

      authenticated.post(
        "/billing/checkout",
        {
          preHandler: authorize([UserRole.FACILITY_ADMIN, UserRole.SUPER_ADMIN]),
        },
        controller.checkout.bind(controller),
      );

      authenticated.post(
        "/billing/portal",
        {
          preHandler: authorize([UserRole.FACILITY_ADMIN, UserRole.SUPER_ADMIN]),
        },
        controller.portal.bind(controller),
      );

      authenticated.get(
        "/billing/subscription",
        {
          preHandler: authorize([UserRole.FACILITY_ADMIN, UserRole.SUPER_ADMIN]),
        },
        controller.getSubscription.bind(controller),
      );
    });

    // Webhook route — NO authentication (Stripe signs the request)
    // Must receive the raw body for signature verification
    app.post(
      "/billing/webhook",
      {
        config: {
          rawBody: true,
        },
      },
      controller.webhook.bind(controller),
    );
  };
}
