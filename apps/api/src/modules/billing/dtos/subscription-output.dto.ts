import { z } from "zod";

/**
 * Subscription output DTO — returned by GET /billing/subscription.
 * Used by the frontend to determine the facility's current plan and feature access.
 */
export const subscriptionOutputSchema = z.object({
  tier: z.enum(["STARTER", "PROFESSIONAL", "ENTERPRISE"]),
  status: z.enum(["active", "past_due", "canceled", "unpaid", "trialing", "incomplete"]),
  currentPeriodStart: z.string().datetime(),
  currentPeriodEnd: z.string().datetime(),
  /** True if subscription is in the grace period (canceled but not yet locked). */
  inGracePeriod: z.boolean(),
});

export type SubscriptionOutputDto = z.infer<typeof subscriptionOutputSchema>;
