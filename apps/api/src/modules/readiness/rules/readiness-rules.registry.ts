/**
 * Registry mapping complaint category codes to their readiness rule sets.
 * Falls back to GenericRule for unknown categories.
 */

import type { ReadinessRule } from "../types/readiness.types.js";
import { GenericRule } from "./generic.rule.js";
import { ChestPainRule } from "./chest-pain.rule.js";
import { FallRule } from "./fall.rule.js";
import { ShortnessOfBreathRule } from "./shortness-of-breath.rule.js";

const registry = new Map<string, ReadinessRule>();

function register(rule: ReadinessRule): void {
  registry.set(rule.code, rule);
}

// Register all complaint-specific rules
register(new ChestPainRule());
register(new FallRule());
register(new ShortnessOfBreathRule());

const genericRule = new GenericRule();

/**
 * Get the readiness rule for a complaint category code.
 * Returns GenericRule as fallback for unregistered categories.
 */
export function getRuleForCategory(categoryCode: string): ReadinessRule {
  return registry.get(categoryCode) ?? genericRule;
}

/** List all registered rule codes (for debugging/admin). */
export function listRegisteredRules(): string[] {
  return Array.from(registry.keys());
}
