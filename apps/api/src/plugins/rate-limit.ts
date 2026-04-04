import rateLimit from "@fastify/rate-limit";
import type { FastifyPluginAsync } from "fastify";

const ipMax = parseInt(process.env.RATE_LIMIT_IP_MAX ?? "5", 10);
const ipTimeWindow = process.env.RATE_LIMIT_IP_WINDOW ?? "1 minute";
const usernameMax = parseInt(process.env.RATE_LIMIT_USERNAME_MAX ?? "10", 10);
const usernameTimeWindow = process.env.RATE_LIMIT_USERNAME_WINDOW ?? "1 minute";

/**
 * Rate-limit plugin scoped to auth routes.
 * Two layers: per-IP (default 5/min) and per-username on login (default 10/min).
 */
export const authRateLimit: FastifyPluginAsync = async (app) => {
  // Layer 1: Per-IP rate limiting on all auth routes
  await app.register(rateLimit, {
    max: ipMax,
    timeWindow: ipTimeWindow,
    nameSpace: "auth-ip-",
    keyGenerator: (request) => request.ip,
    errorResponseBuilder: () => ({
      statusCode: 429,
      error: "Too Many Requests",
      message: "Rate limit exceeded. Please try again later.",
    }),
  });

  // Layer 2: Per-username rate limiting on login route
  // Uses preHandler hook so request body is parsed and email is available
  await app.register(rateLimit, {
    max: usernameMax,
    timeWindow: usernameTimeWindow,
    nameSpace: "auth-username-",
    hook: "preHandler",
    keyGenerator: (request) => {
      const body = request.body as { email?: string } | null;
      return body?.email ?? request.ip;
    },
    errorResponseBuilder: () => ({
      statusCode: 429,
      error: "Too Many Requests",
      message: "Too many login attempts for this account. Please try again later.",
    }),
  });
};
