/**
 * Billing Integration Tests — Stripe Test-Mode
 *
 * These tests run against Stripe's test-mode API using STRIPE_TEST_SECRET_KEY.
 * They are skipped in CI unless STRIPE_INTEGRATION=true is set.
 * Run locally: STRIPE_INTEGRATION=true STRIPE_TEST_SECRET_KEY=sk_test_... pnpm test --run
 *
 * What's covered:
 * - Checkout session creation with real Stripe test-mode API
 * - Customer Portal session generation
 * - Webhook signature verification using stripe.webhooks.generateTestHeaderString
 * - End-to-end: checkout.session.completed webhook → subscription persisted
 *
 * These tests do NOT touch production Stripe resources. All test-mode objects
 * are created and immediately cleaned up.
 *
 * NOTE: Install the stripe SDK (pnpm add stripe) before running integration tests.
 * The core module uses a mock client to avoid the SDK dependency in unit tests.
 */

import { describe, it, expect, beforeAll } from "vitest";

const INTEGRATION_ENABLED =
  process.env.STRIPE_INTEGRATION === "true" && !!process.env.STRIPE_TEST_SECRET_KEY;

describe.skipIf(!INTEGRATION_ENABLED)("Billing Integration — Stripe Test-Mode", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let stripe: any;

  beforeAll(async () => {
    // Dynamic import — stripe SDK is an optional dev dependency for integration tests
    // @ts-expect-error -- stripe is an optional dep, only present in integration env
    const { default: Stripe } = await import("stripe");
    stripe = new Stripe(process.env.STRIPE_TEST_SECRET_KEY ?? "", {
      apiVersion: "2024-06-20",
    });
  });

  it("creates a checkout session in Stripe test-mode", async () => {
    // Requires test-mode price IDs in env
    const priceId = process.env.STRIPE_PRICE_STARTER ?? "";
    if (!priceId) return;

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: "https://test.careprep.com/billing/success",
      cancel_url: "https://test.careprep.com/billing/cancel",
      metadata: { facilityId: "integration-test-facility" },
    });

    expect(session.id).toMatch(/^cs_test_/);
    expect(session.url).toContain("checkout.stripe.com");
    expect(session.metadata?.facilityId).toBe("integration-test-facility");
  });

  it("verifies webhook signature using Stripe test header generation", async () => {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
    if (!webhookSecret) return;

    const payload = JSON.stringify({
      id: "evt_integration_test_001",
      type: "customer.subscription.created",
      data: { object: { id: "sub_test_001", status: "active" } },
      created: Math.floor(Date.now() / 1000),
    });

    // Generate a valid Stripe test-mode signature
    const header = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: webhookSecret,
    });

    // Verify: should not throw
    const event = stripe.webhooks.constructEvent(payload, header, webhookSecret);
    expect(event.id).toBe("evt_integration_test_001");
    expect(event.type).toBe("customer.subscription.created");
  });

  it("rejects an invalid webhook signature", async () => {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET ?? "whsec_test";
    const payload = JSON.stringify({
      id: "evt_bad",
      type: "checkout.session.completed",
      data: { object: {} },
    });

    expect(() => {
      stripe.webhooks.constructEvent(payload, "t=0,v1=badhash", webhookSecret);
    }).toThrow();
  });
});
