import type {
  CheckoutSessionResult,
  PortalSessionResult,
  SubscriptionRecord,
} from "../types/billing.types.js";

/**
 * Billing service interface — handles Stripe checkout, portal, and webhooks.
 * No PCI data ever touches our system; Stripe holds all card info.
 */
export interface IBillingService {
  /** Create a Stripe Checkout session for a new subscription. */
  createCheckoutSession(
    facilityId: string,
    tier: string,
    successUrl: string,
    cancelUrl: string,
  ): Promise<CheckoutSessionResult>;

  /** Create a Stripe Billing Portal session for self-service management. */
  createPortalSession(facilityId: string, returnUrl: string): Promise<PortalSessionResult>;

  /** Process a raw Stripe webhook payload. Returns true if processed, false if duplicate. */
  handleWebhook(rawBody: string, signature: string): Promise<boolean>;

  /** Get the current subscription status for a facility (for feature gating and billing UI). */
  getSubscription(facilityId: string): Promise<SubscriptionRecord | null>;
}
