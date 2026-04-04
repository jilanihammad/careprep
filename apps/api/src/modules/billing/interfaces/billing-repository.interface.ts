import type { SubscriptionTier } from "@careprep/db";
import type { BillingEvent, SubscriptionRecord } from "../types/billing.types.js";

/**
 * Billing repository — subscription CRUD and billing event tracking.
 * Billing events table provides idempotency for webhook processing.
 */
export interface IBillingRepository {
  /** Find subscription by facility ID. */
  findSubscriptionByFacilityId(facilityId: string): Promise<SubscriptionRecord | null>;

  /** Find subscription by Stripe subscription ID. */
  findSubscriptionByStripeId(stripeSubId: string): Promise<SubscriptionRecord | null>;

  /** Upsert subscription (create or update based on facilityId). */
  upsertSubscription(data: {
    facilityId: string;
    stripeSubscriptionId: string;
    tier: SubscriptionTier;
    status: string;
    currentPeriodStart: Date;
    currentPeriodEnd: Date;
  }): Promise<SubscriptionRecord>;

  /** Delete subscription record on cancellation. */
  deleteSubscription(facilityId: string): Promise<void>;

  /** Update the Stripe customer ID on the organization. */
  updateStripeCustomerId(facilityId: string, stripeCustomerId: string): Promise<void>;

  /** Check if a Stripe event has already been processed (idempotency). */
  hasProcessedEvent(stripeEventId: string): Promise<boolean>;

  /** Record a processed billing event. */
  recordEvent(event: Omit<BillingEvent, "id" | "processedAt">): Promise<BillingEvent>;

  /** Get the Stripe customer ID for a facility. */
  getStripeCustomerId(facilityId: string): Promise<string | null>;
}
