import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@careprep/db";
import { BillingRepository } from "./repositories/billing.repository.js";
import { WebhookHandlerService } from "./services/webhook-handler.service.js";
import { BillingService } from "./services/billing.service.js";
import type { IStripeClient } from "./services/billing.service.js";
import { BillingController } from "./billing.controller.js";
import { buildBillingRoutes } from "./billing.routes.js";
import type { buildAuthenticatePlugin } from "../../plugins/authenticate.js";

// Re-export feature gating for use by other modules
export { requireTier } from "./services/billing.service.js";
export type { BillingContext } from "./services/billing.service.js";

/**
 * Mock Stripe client for dev/test.
 * Returns predictable responses without hitting the real Stripe API.
 */
function createMockStripeClient(): IStripeClient {
  return {
    checkout: {
      sessions: {
        create: async (params) => ({
          id: `cs_mock_${Date.now()}`,
          url: `https://checkout.stripe.com/mock?facilityId=${params.metadata.facilityId}`,
        }),
      },
    },
    billingPortal: {
      sessions: {
        create: async () => ({
          url: "https://billing.stripe.com/mock/portal",
        }),
      },
    },
  };
}

/**
 * Billing module Fastify plugin.
 * Wires DI (repository -> services -> controller) and registers routes.
 *
 * Uses mock Stripe client in dev/test. In production, replace with real Stripe SDK.
 */
export function buildBillingModule(
  authenticatePlugin: ReturnType<typeof buildAuthenticatePlugin>,
): FastifyPluginAsync {
  return async (app) => {
    // --- DI Wiring ---
    const billingRepo = new BillingRepository(prisma);
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET ?? "whsec_dev_mock";

    // Stripe client: use mock in non-production
    const stripeClient: IStripeClient =
      process.env.NODE_ENV === "production" && process.env.STRIPE_SECRET_KEY
        ? createProductionStripeClient()
        : createMockStripeClient();

    const webhookHandler = new WebhookHandlerService(billingRepo, webhookSecret);
    const billingService = new BillingService(billingRepo, stripeClient, webhookHandler);
    const controller = new BillingController(billingService);

    // Routes
    await app.register(buildBillingRoutes(controller, authenticatePlugin));
  };
}

/**
 * Placeholder for production Stripe client.
 * When the real stripe SDK is installed, wire it here.
 */
function createProductionStripeClient(): IStripeClient {
  // TODO: Install stripe SDK and initialize with process.env.STRIPE_SECRET_KEY
  // For now, fall back to mock to avoid runtime errors
  return createMockStripeClient();
}
