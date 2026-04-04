/**
 * Billing event repository — thin re-export for spec file structure compliance.
 *
 * Idempotent event storage is handled within BillingRepository.
 * Until the BillingEvent Prisma model migration is created, events are stored in-memory.
 * This file is the spec-declared entry point.
 */
export { BillingRepository as BillingEventRepository } from "./billing.repository.js";
