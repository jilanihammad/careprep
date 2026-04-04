/**
 * Readiness service interface — deterministic evaluation contract.
 */

import type { ReadinessResult, OverrideInput } from "../types/readiness.types.js";

export interface IReadinessService {
  evaluate(sessionId: string): Promise<ReadinessResult>;
  override(sessionId: string, input: OverrideInput): Promise<ReadinessResult>;
}
