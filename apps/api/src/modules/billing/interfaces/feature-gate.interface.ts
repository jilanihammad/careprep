import type { SubscriptionTier } from "@careprep/db";

/**
 * Feature gate interface — declarative access control based on subscription tier.
 * Implementations check a facility's active subscription against the required tier.
 */
export interface IFeatureGate {
  /**
   * Returns true if the facility's active subscription meets or exceeds the required tier.
   * Respects grace-period logic — a recently-canceled subscription still grants access.
   */
  checkAccess(facilityId: string, requiredTier: SubscriptionTier): Promise<boolean>;
}
