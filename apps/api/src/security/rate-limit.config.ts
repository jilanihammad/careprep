/**
 * Tiered rate-limit configuration for HIPAA compliance.
 * - Auth: 5/min/IP (brute-force protection)
 * - PHI read: 60/min/user (bulk extraction prevention)
 * - LLM gen: 10/min/user (cost + abuse prevention)
 */

export interface RateLimitTier {
  max: number;
  timeWindow: string;
  keyGenerator: "ip" | "user";
}

export const rateLimitTiers = {
  auth: {
    max: parseInt(process.env.RATE_LIMIT_AUTH_MAX ?? "5", 10),
    timeWindow: process.env.RATE_LIMIT_AUTH_WINDOW ?? "1 minute",
    keyGenerator: "ip" as const,
  },
  phiRead: {
    max: parseInt(process.env.RATE_LIMIT_PHI_MAX ?? "60", 10),
    timeWindow: process.env.RATE_LIMIT_PHI_WINDOW ?? "1 minute",
    keyGenerator: "user" as const,
  },
  llmGeneration: {
    max: parseInt(process.env.RATE_LIMIT_LLM_MAX ?? "10", 10),
    timeWindow: process.env.RATE_LIMIT_LLM_WINDOW ?? "1 minute",
    keyGenerator: "user" as const,
  },
} as const;
