import type { SubscriptionTier } from "@careprep/db";

// Re-export for convenience within the module
export { SubscriptionTier } from "@careprep/db";

/**
 * Stripe webhook event types we handle.
 * Only events relevant to subscription lifecycle and payment status.
 */
export enum WebhookEventType {
  SUBSCRIPTION_CREATED = "customer.subscription.created",
  SUBSCRIPTION_UPDATED = "customer.subscription.updated",
  SUBSCRIPTION_DELETED = "customer.subscription.deleted",
  INVOICE_PAID = "invoice.paid",
  PAYMENT_FAILED = "invoice.payment_failed",
  CHECKOUT_COMPLETED = "checkout.session.completed",
}

/**
 * Subscription status values from Stripe.
 * We store these as strings to match Stripe's API.
 */
export type SubscriptionStatus =
  | "active"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "trialing"
  | "incomplete";

/**
 * Billing event record for idempotent webhook processing.
 * Every processed Stripe event is recorded to prevent duplicates.
 */
export interface BillingEvent {
  id: string;
  stripeEventId: string;
  eventType: string;
  facilityId: string | null;
  processedAt: Date;
  payload: Record<string, unknown>;
}

/**
 * Internal subscription representation.
 * Maps to the Prisma Subscription model.
 */
export interface SubscriptionRecord {
  id: string;
  facilityId: string;
  stripeSubscriptionId: string;
  tier: SubscriptionTier;
  status: string;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
}

/**
 * Checkout session result from Stripe.
 */
export interface CheckoutSessionResult {
  sessionId: string;
  url: string;
}

/**
 * Portal session result from Stripe.
 */
export interface PortalSessionResult {
  url: string;
}

/** Grace period duration in days after subscription lapse. */
export const GRACE_PERIOD_DAYS = 14;

/**
 * Tier hierarchy for feature gating.
 * Higher number = more features.
 */
export const TIER_LEVEL: Record<SubscriptionTier, number> = {
  STARTER: 1,
  PROFESSIONAL: 2,
  ENTERPRISE: 3,
};
