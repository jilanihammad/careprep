import type { ShiftBoundary } from "../types/analytics.types.js";

/** Redis cache TTL for analytics rollup results (5 minutes). */
export const ANALYTICS_CACHE_TTL_SECONDS = 300;

/** Rollup job schedule — runs daily at 01:00 UTC. */
export const ROLLUP_CRON_SCHEDULE = "0 1 * * *";

/** Telemetry writer: how often to flush in-memory queue to DB (ms). */
export const TELEMETRY_FLUSH_INTERVAL_MS = 5_000;

/** Telemetry writer: auto-flush when queue reaches this size. */
export const TELEMETRY_MAX_QUEUE_SIZE = 100;

/** Default shift boundaries (facility-configurable via FacilityConfig). */
export const DEFAULT_SHIFT_BOUNDARY: ShiftBoundary = {
  dayStart: "07:00",
  nightStart: "19:00",
};
