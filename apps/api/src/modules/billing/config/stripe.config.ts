/**
 * Stripe configuration — all Stripe-related env var references in one place.
 * Values come from AWS Secrets Manager in production (injected as env vars).
 * Dev/test fall back to mock values — never real credentials.
 */
export const stripeConfig = {
  /** Stripe secret API key — from Secrets Manager in prod. */
  secretKey: process.env.STRIPE_SECRET_KEY ?? "",

  /** Webhook signing secret — validates incoming Stripe events. */
  webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "whsec_dev_mock",

  /** Stripe Price IDs by subscription tier. */
  priceIds: {
    STARTER: process.env.STRIPE_PRICE_STARTER ?? "price_starter",
    PROFESSIONAL: process.env.STRIPE_PRICE_PROFESSIONAL ?? "price_professional",
    ENTERPRISE: process.env.STRIPE_PRICE_ENTERPRISE ?? "price_enterprise",
  },
} as const;

/** Stripe-managed product IDs (not price IDs) — used for display/lookup only. */
export const stripeProductIds = {
  STARTER: process.env.STRIPE_PRODUCT_STARTER ?? "",
  PROFESSIONAL: process.env.STRIPE_PRODUCT_PROFESSIONAL ?? "",
  ENTERPRISE: process.env.STRIPE_PRODUCT_ENTERPRISE ?? "",
} as const;
