import { describe, it, expect, vi, beforeEach } from "vitest";
import { SubscriptionTier } from "@careprep/db";
import {
  WebhookHandlerService,
  verifyStripeSignature,
  WebhookSignatureError,
} from "../services/webhook-handler.service.js";
import { BillingService, requireTier } from "../services/billing.service.js";
import type { BillingContext } from "../services/billing.service.js";
import type { IStripeClient } from "../services/billing.service.js";
import type { IBillingRepository } from "../interfaces/billing-repository.interface.js";
import type { SubscriptionRecord, BillingEvent } from "../types/billing.types.js";
import { GRACE_PERIOD_DAYS } from "../types/billing.types.js";
import type { FastifyRequest, FastifyReply, HookHandlerDoneFunction } from "fastify";

// ============================
// Mock Repository Factory
// ============================
function createMockRepo(overrides: Partial<IBillingRepository> = {}): IBillingRepository {
  const processedEvents = new Set<string>();

  return {
    findSubscriptionByFacilityId: vi.fn().mockResolvedValue(null),
    findSubscriptionByStripeId: vi.fn().mockResolvedValue(null),
    upsertSubscription: vi.fn().mockImplementation(async (data) => ({
      id: "sub-001",
      ...data,
    })),
    deleteSubscription: vi.fn().mockResolvedValue(undefined),
    updateStripeCustomerId: vi.fn().mockResolvedValue(undefined),
    hasProcessedEvent: vi.fn().mockImplementation(async (id: string) => processedEvents.has(id)),
    recordEvent: vi.fn().mockImplementation(async (event) => {
      processedEvents.add(event.stripeEventId);
      return {
        id: "evt-001",
        ...event,
        processedAt: new Date(),
      } as BillingEvent;
    }),
    getStripeCustomerId: vi.fn().mockResolvedValue(null),
    ...overrides,
  };
}

// ============================
// Mock Stripe Client
// ============================
function createMockStripe(): IStripeClient {
  return {
    checkout: {
      sessions: {
        create: vi.fn().mockResolvedValue({
          id: "cs_test_123",
          url: "https://checkout.stripe.com/test",
        }),
      },
    },
    billingPortal: {
      sessions: {
        create: vi.fn().mockResolvedValue({
          url: "https://billing.stripe.com/test/portal",
        }),
      },
    },
  };
}

// ============================
// Helper: create a mock Stripe webhook event JSON
// ============================
function makeWebhookPayload(
  eventId: string,
  eventType: string,
  dataObject: Record<string, unknown>,
): string {
  return JSON.stringify({
    id: eventId,
    type: eventType,
    data: { object: dataObject },
    created: Math.floor(Date.now() / 1000),
  });
}

// ============================
// Webhook Signature Verification
// ============================
describe("Webhook Signature Verification", () => {
  it("accepts test_ prefixed signatures in dev mode", () => {
    const payload = makeWebhookPayload("evt_001", "checkout.session.completed", {});
    const event = verifyStripeSignature(payload, "test_signature", "whsec_test");
    expect(event.id).toBe("evt_001");
    expect(event.type).toBe("checkout.session.completed");
  });

  it("rejects signatures missing required parts", () => {
    const payload = makeWebhookPayload("evt_002", "invoice.paid", {});
    expect(() => verifyStripeSignature(payload, "invalid_format", "whsec_test")).toThrow(
      WebhookSignatureError,
    );
  });

  it("rejects timestamps older than 5 minutes", () => {
    const payload = makeWebhookPayload("evt_003", "invoice.paid", {});
    const oldTimestamp = Math.floor(Date.now() / 1000) - 600; // 10 minutes ago
    const signature = `t=${oldTimestamp},v1=fakehash`;

    expect(() => verifyStripeSignature(payload, signature, "whsec_test")).toThrow(
      "Webhook timestamp too old",
    );
  });

  it("throws WebhookSignatureError when webhook secret is empty", () => {
    const payload = makeWebhookPayload("evt_004", "invoice.paid", {});
    const now = Math.floor(Date.now() / 1000);
    const signature = `t=${now},v1=fakehash`;

    expect(() => verifyStripeSignature(payload, signature, "")).toThrow(
      "Webhook secret not configured",
    );
  });
});

// ============================
// Idempotent Event Processing
// ============================
describe("Idempotent Webhook Processing", () => {
  let repo: IBillingRepository;
  let handler: WebhookHandlerService;

  beforeEach(() => {
    repo = createMockRepo();
    handler = new WebhookHandlerService(repo, "whsec_test");
  });

  it("processes an event and records it", async () => {
    const payload = makeWebhookPayload("evt_100", "customer.subscription.created", {
      id: "sub_stripe_1",
      customer: "cus_1",
      status: "active",
      metadata: { facilityId: "fac-001" },
      items: { data: [{ price: { lookup_key: "professional" } }] },
      current_period_start: Math.floor(Date.now() / 1000),
      current_period_end: Math.floor(Date.now() / 1000) + 2592000,
    });

    const result = await handler.process(payload, "test_sig");
    expect(result).toBe(true);
    expect(repo.recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        stripeEventId: "evt_100",
        eventType: "customer.subscription.created",
      }),
    );
  });

  it("skips duplicate events (idempotent)", async () => {
    const payload = makeWebhookPayload("evt_200", "invoice.paid", {
      id: "inv_1",
      customer: "cus_1",
      subscription: "sub_1",
      status: "paid",
    });

    // First call — processed
    await handler.process(payload, "test_sig");

    // Second call — should be skipped
    const result = await handler.process(payload, "test_sig");
    expect(result).toBe(false);
  });

  it("records unknown event types without error", async () => {
    const payload = makeWebhookPayload("evt_300", "unknown.event.type", {
      some: "data",
    });

    const result = await handler.process(payload, "test_sig");
    expect(result).toBe(true);
    expect(repo.recordEvent).toHaveBeenCalled();
  });
});

// ============================
// Checkout Session Creation
// ============================
describe("Checkout Session Creation", () => {
  let repo: IBillingRepository;
  let stripe: IStripeClient;
  let service: BillingService;

  beforeEach(() => {
    repo = createMockRepo();
    stripe = createMockStripe();
    const webhookHandler = new WebhookHandlerService(repo, "whsec_test");
    service = new BillingService(repo, stripe, webhookHandler);
  });

  it("creates a checkout session with correct parameters", async () => {
    const result = await service.createCheckoutSession(
      "fac-001",
      "PROFESSIONAL",
      "https://app.test/success",
      "https://app.test/cancel",
    );

    expect(result.sessionId).toBe("cs_test_123");
    expect(result.url).toBe("https://checkout.stripe.com/test");
    expect(stripe.checkout.sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "subscription",
        line_items: [{ price: "price_professional", quantity: 1 }],
        success_url: "https://app.test/success",
        cancel_url: "https://app.test/cancel",
        metadata: { facilityId: "fac-001" },
      }),
    );
  });

  it("throws on unknown tier", async () => {
    await expect(
      service.createCheckoutSession("fac-001", "INVALID_TIER", "https://a.com", "https://b.com"),
    ).rejects.toThrow("Unknown subscription tier");
  });

  it("includes existing customer ID if available", async () => {
    vi.mocked(repo.getStripeCustomerId).mockResolvedValue("cus_existing");

    await service.createCheckoutSession("fac-001", "STARTER", "https://a.com", "https://b.com");

    expect(stripe.checkout.sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: "cus_existing",
      }),
    );
  });
});

// ============================
// Feature Gating (requireTier preHandler)
// ============================
describe("Feature Gating — requireTier", () => {
  function createMockRequest(billingContext?: BillingContext): FastifyRequest {
    const req = {
      user: { sub: "user-001", role: "FACILITY_ADMIN", fid: "fac-001", iat: 0, exp: 0 },
    } as unknown as FastifyRequest;

    if (billingContext) {
      (req as unknown as Record<string, unknown>).billingContext = billingContext;
    }

    return req;
  }

  it("allows access when subscription tier meets minimum", () => {
    const handler = requireTier(SubscriptionTier.PROFESSIONAL);
    const req = createMockRequest({
      tier: SubscriptionTier.ENTERPRISE,
      status: "active",
      currentPeriodEnd: new Date(Date.now() + 86400000),
    });
    const done = vi.fn();

    handler(req, {} as FastifyReply, done as unknown as HookHandlerDoneFunction);
    expect(done).toHaveBeenCalledWith();
  });

  it("blocks access when subscription tier is below minimum", () => {
    const handler = requireTier(SubscriptionTier.ENTERPRISE);
    const req = createMockRequest({
      tier: SubscriptionTier.STARTER,
      status: "active",
      currentPeriodEnd: new Date(Date.now() + 86400000),
    });
    const done = vi.fn();

    handler(req, {} as FastifyReply, done as unknown as HookHandlerDoneFunction);
    expect(done).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("ENTERPRISE"),
      }),
    );
  });

  it("blocks access when no billing context exists", () => {
    const handler = requireTier(SubscriptionTier.STARTER);
    const req = createMockRequest(/* no billing context */);
    const done = vi.fn();

    handler(req, {} as FastifyReply, done as unknown as HookHandlerDoneFunction);
    expect(done).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("Active subscription required"),
      }),
    );
  });

  it("blocks when no user on request", () => {
    const handler = requireTier(SubscriptionTier.STARTER);
    const req = {} as FastifyRequest;
    const done = vi.fn();

    handler(req, {} as FastifyReply, done as unknown as HookHandlerDoneFunction);
    expect(done).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("Authentication required"),
      }),
    );
  });
});

// ============================
// Grace Period Logic
// ============================
describe("Grace Period Logic", () => {
  function createMockRequest(billingContext: BillingContext): FastifyRequest {
    const req = {
      user: { sub: "user-001", role: "FACILITY_ADMIN", fid: "fac-001", iat: 0, exp: 0 },
    } as unknown as FastifyRequest;
    (req as unknown as Record<string, unknown>).billingContext = billingContext;
    return req;
  }

  it("allows access during grace period for canceled subscription", () => {
    const handler = requireTier(SubscriptionTier.STARTER);
    const req = createMockRequest({
      tier: SubscriptionTier.PROFESSIONAL,
      status: "canceled",
      currentPeriodEnd: new Date(), // just ended, within grace period
    });
    const done = vi.fn();

    handler(req, {} as FastifyReply, done as unknown as HookHandlerDoneFunction);
    expect(done).toHaveBeenCalledWith(); // no error
  });

  it("blocks access after grace period expires", () => {
    const handler = requireTier(SubscriptionTier.STARTER);
    const pastGrace = new Date();
    pastGrace.setDate(pastGrace.getDate() - (GRACE_PERIOD_DAYS + 1));

    const req = createMockRequest({
      tier: SubscriptionTier.PROFESSIONAL,
      status: "canceled",
      currentPeriodEnd: pastGrace,
    });
    const done = vi.fn();

    handler(req, {} as FastifyReply, done as unknown as HookHandlerDoneFunction);
    expect(done).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("expired"),
      }),
    );
  });

  it("allows past_due subscriptions within grace period", () => {
    const handler = requireTier(SubscriptionTier.STARTER);
    const req = createMockRequest({
      tier: SubscriptionTier.STARTER,
      status: "past_due",
      currentPeriodEnd: new Date(), // just entered past_due
    });
    const done = vi.fn();

    handler(req, {} as FastifyReply, done as unknown as HookHandlerDoneFunction);
    expect(done).toHaveBeenCalledWith(); // no error, within grace
  });

  it("handles subscription deleted webhook with grace period", async () => {
    const repo = createMockRepo();
    const handler = new WebhookHandlerService(repo, "whsec_test");

    const payload = makeWebhookPayload("evt_del_1", "customer.subscription.deleted", {
      id: "sub_stripe_del",
      customer: "cus_del",
      status: "canceled",
      metadata: { facilityId: "fac-grace" },
      items: { data: [{ price: { lookup_key: "starter" } }] },
      current_period_start: Math.floor(Date.now() / 1000) - 2592000,
      current_period_end: Math.floor(Date.now() / 1000),
    });

    await handler.process(payload, "test_sig");

    // Verify upsert was called with canceled status (not deleted)
    expect(repo.upsertSubscription).toHaveBeenCalledWith(
      expect.objectContaining({
        facilityId: "fac-grace",
        status: "canceled",
      }),
    );

    // Verify grace period end is roughly GRACE_PERIOD_DAYS from now
    const callArgs = vi.mocked(repo.upsertSubscription).mock.calls[0]?.[0];
    const periodEnd = callArgs?.currentPeriodEnd;
    if (periodEnd) {
      const daysFromNow = (periodEnd.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
      expect(daysFromNow).toBeGreaterThan(GRACE_PERIOD_DAYS - 1);
      expect(daysFromNow).toBeLessThanOrEqual(GRACE_PERIOD_DAYS);
    }
  });
});

// ============================
// Payment Failed Event
// ============================
describe("Payment Failed — Downstream Event", () => {
  it("emits payment_failed event for downstream banner", async () => {
    const existingSub: SubscriptionRecord = {
      id: "sub-001",
      facilityId: "fac-pf",
      stripeSubscriptionId: "sub_stripe_pf",
      tier: SubscriptionTier.PROFESSIONAL,
      status: "active",
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 2592000000),
    };

    const repo = createMockRepo({
      findSubscriptionByStripeId: vi.fn().mockResolvedValue(existingSub),
    });
    const handler = new WebhookHandlerService(repo, "whsec_test");

    const listener = vi.fn();
    handler.onBillingEvent(listener);

    const payload = makeWebhookPayload("evt_pf_1", "invoice.payment_failed", {
      id: "inv_pf",
      customer: "cus_pf",
      subscription: "sub_stripe_pf",
      status: "open",
    });

    await handler.process(payload, "test_sig");

    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "payment_failed",
        facilityId: "fac-pf",
      }),
    );

    // Verify subscription status updated to past_due
    expect(repo.upsertSubscription).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "past_due",
      }),
    );
  });
});
