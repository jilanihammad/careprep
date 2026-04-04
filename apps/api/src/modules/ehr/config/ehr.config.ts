import type { EHRResourceType } from "../types/ehr.types.js";

/** Per-resource TTL in seconds. */
export const RESOURCE_TTL: Record<EHRResourceType, number> = {
  vitals: 5 * 60, // 5 min
  medications: 15 * 60, // 15 min
  allergies: 15 * 60, // 15 min
  labs: 30 * 60, // 30 min
  conditions: 60 * 60, // 60 min
  patient: 60 * 60, // 60 min
  carePlan: 30 * 60, // 30 min
  diagnosticReports: 30 * 60, // 30 min
  functionalStatus: 30 * 60, // 30 min
};

/** Which adapter implementation to use. Defaults to "mock". */
export function getActiveAdapter(): string {
  return process.env.EHR_ADAPTER ?? "mock";
}

/** Circuit breaker config */
export const CIRCUIT_BREAKER = {
  failureThreshold: 5,
  failureWindowMs: 30_000, // 30s
  halfOpenDelayMs: 60_000, // 60s
};

/** Retry config */
export const RETRY = {
  maxAttempts: 3,
  baseDelayMs: 200,
};

/** Cache key format */
export function buildCacheKey(
  facilityId: string,
  patientId: string,
  resourceType: EHRResourceType,
): string {
  return `ehr:v1:${facilityId}:${patientId}:${resourceType}`;
}
