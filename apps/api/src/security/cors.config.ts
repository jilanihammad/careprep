import type { FastifyCorsOptions } from "@fastify/cors";

/**
 * CORS whitelist configuration — app domains only.
 * Configurable via CORS_ORIGINS env var (comma-separated).
 */
export function buildCorsOptions(): FastifyCorsOptions {
  const envOrigins = process.env.CORS_ORIGINS;

  if (process.env.NODE_ENV === "production") {
    if (!envOrigins) {
      // Fail-closed: no wildcard in production
      return {
        origin: false,
        credentials: true,
      };
    }

    const allowedOrigins = envOrigins.split(",").map((o) => o.trim());
    return {
      origin: allowedOrigins,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Emergency-Access", "X-Emergency-Reason"],
    };
  }

  // Development: allow all origins
  return {
    origin: true,
    credentials: true,
  };
}
