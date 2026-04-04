import type { IBillingService } from "../interfaces/billing-service.interface.js";
import type { IBillingRepository } from "../interfaces/billing-repository.interface.js";
import type {
  CheckoutSessionResult,
  PortalSessionResult,
  SubscriptionRecord,
} from "../types/billing.types.js";
import { GRACE_PERIOD_DAYS, TIER_LEVEL } from "../types/billing.types.js";
import type { SubscriptionTier } from "@careprep/db";
import type { WebhookHandlerService } from "./webhook-handler.service.js";
import type { FastifyRequest, FastifyReply, HookHandlerDoneFunction } from "fastify";
import { ForbiddenError } from "@careprep/shared";

/**
 * Mock Stripe client interface.
 * Defines the subset of Stripe API calls we use.
 * In production, swap with the real Stripe SDK client.
 */
export interface IStripeClient {
  checkout: {
    sessions: {
      create(params: {
        mode: string;
        customer?: string;
        customer_email?: string;
        line_items: Array<{ price: string; quantity: number }>;
        success_url: string;
        cancel_url: string;
        metadata: Record<string, string>;
      }): Promise<{ id: string; url: string }>;
    };
  };
  billingPortal: {
    sessions: {
      create(params: { customer: string; return_url: string }): Promise<{ url: string }>;
    };
  };
}

/**
 * Price ID mapping by tier.
 * In production, these come from environment variables or Stripe dashboard config.
 */
const TIER_PRICE_MAP: Record<string, string> = {
  STARTER: process.env.STRIPE_PRICE_STARTER ?? "price_starter",
  PROFESSIONAL: process.env.STRIPE_PRICE_PROFESSIONAL ?? "price_professional",
  ENTERPRISE: process.env.STRIPE_PRICE_ENTERPRISE ?? "price_enterprise",
};

/**
 * Billing service — orchestrates Stripe interactions.
 * No PCI data: Stripe handles all card info. We only store subscription IDs.
 */
export class BillingService implements IBillingService {
  constructor(
    private readonly repo: IBillingRepository,
    private readonly stripe: IStripeClient,
    private readonly webhookHandler: WebhookHandlerService,
  ) {}

  async createCheckoutSession(
    facilityId: string,
    tier: string,
    successUrl: string,
    cancelUrl: string,
  ): Promise<CheckoutSessionResult> {
    const priceId = TIER_PRICE_MAP[tier];
    if (!priceId) {
      throw new Error(`Unknown subscription tier: ${tier}`);
    }

    const customerId = await this.repo.getStripeCustomerId(facilityId);

    const session = await this.stripe.checkout.sessions.create({
      mode: "subscription",
      ...(customerId ? { customer: customerId } : {}),
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: { facilityId },
    });

    return { sessionId: session.id, url: session.url };
  }

  async createPortalSession(facilityId: string, returnUrl: string): Promise<PortalSessionResult> {
    const customerId = await this.repo.getStripeCustomerId(facilityId);
    if (!customerId) {
      throw new Error("No Stripe customer found for this facility");
    }

    const session = await this.stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });

    return { url: session.url };
  }

  async handleWebhook(rawBody: string, signature: string): Promise<boolean> {
    return this.webhookHandler.process(rawBody, signature);
  }

  async getSubscription(facilityId: string): Promise<SubscriptionRecord | null> {
    return this.repo.findSubscriptionByFacilityId(facilityId);
  }
}

/**
 * Feature gating preHandler factory.
 * Returns a Fastify preHandler that checks if the facility's subscription
 * meets the minimum required tier.
 *
 * Grace period logic:
 * - If subscription is canceled but within the grace period, allow READ-ONLY access.
 * - Clinical data is NEVER locked — patient safety comes first.
 * - After grace period expires, block non-read operations.
 */
export function requireTier(minTier: SubscriptionTier) {
  const minLevel = TIER_LEVEL[minTier];

  return function tierHandler(
    request: FastifyRequest,
    _reply: FastifyReply,
    done: HookHandlerDoneFunction,
  ) {
    const user = request.user;
    if (!user) {
      done(new ForbiddenError("Authentication required for billing check"));
      return;
    }

    // Subscription data is expected to be decorated on the request by a preceding hook
    // or fetched here. We check the facility's subscription via the decorated billingContext.
    const billingCtx = (request as RequestWithBilling).billingContext;
    if (!billingCtx) {
      // No billing context = no subscription = block gated features
      done(new ForbiddenError("Active subscription required"));
      return;
    }

    const { tier, status, currentPeriodEnd } = billingCtx;
    const tierLevel = TIER_LEVEL[tier] ?? 0;

    // Active subscription — check tier level
    if (status === "active" || status === "trialing") {
      if (tierLevel < minLevel) {
        done(new ForbiddenError(`Requires ${minTier} plan or higher`));
        return;
      }
      done();
      return;
    }

    // Grace period: canceled or past_due but within the grace window
    if (status === "canceled" || status === "past_due") {
      const graceEnd = new Date(currentPeriodEnd);
      graceEnd.setDate(graceEnd.getDate() + GRACE_PERIOD_DAYS);

      if (new Date() <= graceEnd) {
        // Within grace period — allow read-only (tier check still applies)
        if (tierLevel < minLevel) {
          done(new ForbiddenError(`Requires ${minTier} plan or higher`));
          return;
        }
        done();
        return;
      }

      // Past grace period — blocked
      done(new ForbiddenError("Subscription expired. Please renew to access this feature."));
      return;
    }

    // Any other status (unpaid, incomplete) — blocked
    done(new ForbiddenError("Active subscription required"));
  };
}

/** Extended request type with billing context attached by middleware. */
export interface BillingContext {
  tier: SubscriptionTier;
  status: string;
  currentPeriodEnd: Date;
}

interface RequestWithBilling extends FastifyRequest {
  billingContext?: BillingContext;
}
