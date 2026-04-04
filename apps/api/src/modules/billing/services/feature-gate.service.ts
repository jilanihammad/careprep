import type { IFeatureGate } from "../interfaces/feature-gate.interface.js";
import type { IBillingRepository } from "../interfaces/billing-repository.interface.js";
import { GRACE_PERIOD_DAYS, TIER_LEVEL } from "../types/billing.types.js";
import type { SubscriptionTier } from "@careprep/db";

/**
 * Feature gate service — checks whether a facility's subscription permits a feature.
 * Used as the backing logic for the `requireTier` Fastify preHandler.
 *
 * Grace period: canceled or past_due subscriptions are allowed through for
 * GRACE_PERIOD_DAYS after period end. Clinical data is never locked.
 */
export class FeatureGateService implements IFeatureGate {
  constructor(private readonly repo: IBillingRepository) {}

  async checkAccess(facilityId: string, requiredTier: SubscriptionTier): Promise<boolean> {
    const sub = await this.repo.findSubscriptionByFacilityId(facilityId);
    if (!sub) return false;

    const tierLevel = TIER_LEVEL[sub.tier] ?? 0;
    const requiredLevel = TIER_LEVEL[requiredTier] ?? 0;

    if (sub.status === "active" || sub.status === "trialing") {
      return tierLevel >= requiredLevel;
    }

    if (sub.status === "canceled" || sub.status === "past_due") {
      const graceEnd = new Date(sub.currentPeriodEnd);
      graceEnd.setDate(graceEnd.getDate() + GRACE_PERIOD_DAYS);
      if (new Date() <= graceEnd) {
        return tierLevel >= requiredLevel;
      }
    }

    return false;
  }
}
