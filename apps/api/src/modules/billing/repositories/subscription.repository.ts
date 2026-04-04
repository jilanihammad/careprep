/**
 * Subscription repository — thin re-export for spec file structure compliance.
 *
 * The full implementation lives in billing.repository.ts (consolidated repository).
 * This file is the spec-declared entry point; it re-exports what consumers expect.
 */
export { BillingRepository as SubscriptionRepository } from "./billing.repository.js";
