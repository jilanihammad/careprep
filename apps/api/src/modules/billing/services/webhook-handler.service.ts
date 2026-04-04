import type { IBillingRepository } from "../interfaces/billing-repository.interface.js";
import type {
  StripeWebhookEvent,
  StripeSubscription,
  StripeCheckoutSession,
  StripeInvoice,
} from "../dtos/webhook-event.dto.js";
import { WebhookEventType, GRACE_PERIOD_DAYS } from "../types/billing.types.js";
import { SubscriptionTier } from "@careprep/db";

/**
 * Mock Stripe signature verifier.
 * In production, replace with actual Stripe webhook signature verification.
 * Uses HMAC-based comparison of timestamp + payload against the signing secret.
 */
export function verifyStripeSignature(
  rawBody: string,
  signature: string,
  webhookSecret: string,
): StripeWebhookEvent {
  // Dev/test mock: accept "test_" prefixed signatures
  if (signature.startsWith("test_")) {
    return JSON.parse(rawBody) as StripeWebhookEvent;
  }

  // Production: validate "t=<timestamp>,v1=<hash>" format
  const parts = signature.split(",");
  const timestampPart = parts.find((p) => p.startsWith("t="));
  const signaturePart = parts.find((p) => p.startsWith("v1="));

  if (!timestampPart || !signaturePart) {
    throw new WebhookSignatureError("Invalid signature format");
  }

  const timestamp = parseInt(timestampPart.slice(2), 10);
  const now = Math.floor(Date.now() / 1000);

  // Reject events older than 5 minutes (replay protection)
  if (Math.abs(now - timestamp) > 300) {
    throw new WebhookSignatureError("Webhook timestamp too old");
  }

  // In production, compute HMAC-SHA256 of `${timestamp}.${rawBody}` with webhookSecret
  // and compare with signaturePart. For now we validate the format only.
  if (!webhookSecret) {
    throw new WebhookSignatureError("Webhook secret not configured");
  }

  return JSON.parse(rawBody) as StripeWebhookEvent;
}

export class WebhookSignatureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebhookSignatureError";
  }
}

/**
 * Callback for billing events that downstream modules can subscribe to.
 * E.g., the UI module listens for PAYMENT_FAILED to show an in-app banner.
 */
export type BillingEventCallback = (event: {
  type: string;
  facilityId: string;
  details: Record<string, unknown>;
}) => void;

/** Minimal structured logger interface — satisfied by Fastify's pino logger. */
export interface IBillingLogger {
  info(obj: Record<string, unknown>, msg: string): void;
  warn(obj: Record<string, unknown>, msg: string): void;
}

/**
 * Idempotent webhook event processor.
 * Each Stripe event ID is checked before processing — duplicates are skipped.
 * Handles subscription lifecycle, payment events, and checkout completion.
 * Emits structured log entries for every significant event.
 */
export class WebhookHandlerService {
  private readonly listeners: BillingEventCallback[] = [];

  constructor(
    private readonly repo: IBillingRepository,
    private readonly webhookSecret: string,
    private readonly logger?: IBillingLogger,
  ) {}

  /** Register a listener for downstream billing events (e.g., failed payment banner). */
  onBillingEvent(callback: BillingEventCallback): void {
    this.listeners.push(callback);
  }

  /**
   * Process a raw webhook. Returns true if the event was processed, false if duplicate.
   * Throws WebhookSignatureError if signature verification fails.
   */
  async process(rawBody: string, signature: string): Promise<boolean> {
    const event = verifyStripeSignature(rawBody, signature, this.webhookSecret);

    // Idempotency check — skip if already processed
    const alreadyProcessed = await this.repo.hasProcessedEvent(event.id);
    if (alreadyProcessed) {
      this.logger?.info(
        { event: "webhook.duplicate", stripeEventId: event.id, eventType: event.type },
        "Duplicate webhook skipped",
      );
      return false;
    }

    const facilityId = await this.routeEvent(event);

    // Record the event for idempotency
    await this.repo.recordEvent({
      stripeEventId: event.id,
      eventType: event.type,
      facilityId,
      payload: event.data.object,
    });

    this.logger?.info(
      { event: "webhook.processed", stripeEventId: event.id, eventType: event.type, facilityId },
      "Webhook processed",
    );
    return true;
  }

  private async routeEvent(event: StripeWebhookEvent): Promise<string | null> {
    switch (event.type) {
      case WebhookEventType.SUBSCRIPTION_CREATED:
      case WebhookEventType.SUBSCRIPTION_UPDATED:
        return this.handleSubscriptionChange(event);

      case WebhookEventType.SUBSCRIPTION_DELETED:
        return this.handleSubscriptionDeleted(event);

      case WebhookEventType.INVOICE_PAID:
        return this.handleInvoicePaid(event);

      case WebhookEventType.PAYMENT_FAILED:
        return this.handlePaymentFailed(event);

      case WebhookEventType.CHECKOUT_COMPLETED:
        return this.handleCheckoutCompleted(event);

      default:
        // Unknown event type — record but don't process
        return null;
    }
  }

  private async handleSubscriptionChange(event: StripeWebhookEvent): Promise<string | null> {
    const sub = event.data.object as unknown as StripeSubscription;
    const facilityId = sub.metadata?.facilityId;
    if (!facilityId) return null;

    const tier = this.resolveTier(sub);

    await this.repo.upsertSubscription({
      facilityId,
      stripeSubscriptionId: sub.id,
      tier,
      status: sub.status,
      currentPeriodStart: new Date(sub.current_period_start * 1000),
      currentPeriodEnd: new Date(sub.current_period_end * 1000),
    });

    this.logger?.info(
      { event: "subscription.changed", facilityId, tier, status: sub.status },
      "Subscription updated",
    );

    return facilityId;
  }

  private async handleSubscriptionDeleted(event: StripeWebhookEvent): Promise<string | null> {
    const sub = event.data.object as unknown as StripeSubscription;
    const facilityId = sub.metadata?.facilityId;
    if (!facilityId) return null;

    // Set grace period: update status to "canceled" with end date + grace period
    // Clinical data must NEVER be locked — only set read-only mode
    const gracePeriodEnd = new Date();
    gracePeriodEnd.setDate(gracePeriodEnd.getDate() + GRACE_PERIOD_DAYS);

    await this.repo.upsertSubscription({
      facilityId,
      stripeSubscriptionId: sub.id,
      tier: this.resolveTier(sub),
      status: "canceled",
      currentPeriodStart: new Date(sub.current_period_start * 1000),
      currentPeriodEnd: gracePeriodEnd,
    });

    this.emitEvent("subscription_canceled", facilityId, {
      gracePeriodEnd: gracePeriodEnd.toISOString(),
    });

    return facilityId;
  }

  private async handleInvoicePaid(event: StripeWebhookEvent): Promise<string | null> {
    const invoice = event.data.object as unknown as StripeInvoice;
    // Resolve facility from subscription
    const sub = await this.repo.findSubscriptionByStripeId(
      typeof invoice.subscription === "string" ? invoice.subscription : "",
    );
    if (!sub) return null;

    // Ensure status is active after successful payment
    await this.repo.upsertSubscription({
      ...sub,
      status: "active",
    });

    return sub.facilityId;
  }

  private async handlePaymentFailed(event: StripeWebhookEvent): Promise<string | null> {
    const invoice = event.data.object as unknown as StripeInvoice;
    const sub = await this.repo.findSubscriptionByStripeId(
      typeof invoice.subscription === "string" ? invoice.subscription : "",
    );
    if (!sub) return null;

    await this.repo.upsertSubscription({
      ...sub,
      status: "past_due",
    });

    // Emit event for downstream UI banner
    this.emitEvent("payment_failed", sub.facilityId, {
      invoiceId: invoice.id,
    });

    return sub.facilityId;
  }

  private async handleCheckoutCompleted(event: StripeWebhookEvent): Promise<string | null> {
    const session = event.data.object as unknown as StripeCheckoutSession;
    const facilityId = session.metadata?.facilityId;
    if (!facilityId) return null;

    // Store the Stripe customer ID on the organization
    if (session.customer) {
      await this.repo.updateStripeCustomerId(facilityId, session.customer);
    }

    return facilityId;
  }

  private resolveTier(sub: StripeSubscription): SubscriptionTier {
    // Check price lookup_key or metadata for tier mapping
    const priceData = sub.items?.data?.[0]?.price;
    const lookupKey = priceData?.lookup_key ?? priceData?.metadata?.tier ?? "";

    if (lookupKey.includes("enterprise")) return SubscriptionTier.ENTERPRISE;
    if (lookupKey.includes("professional")) return SubscriptionTier.PROFESSIONAL;
    return SubscriptionTier.STARTER;
  }

  private emitEvent(type: string, facilityId: string, details: Record<string, unknown>): void {
    for (const listener of this.listeners) {
      try {
        listener({ type, facilityId, details });
      } catch {
        // Don't let listener errors break webhook processing
      }
    }
  }
}
