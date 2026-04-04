import rateLimit from "@fastify/rate-limit";
import type { FastifyPluginAsync } from "fastify";

/**
 * Rate-limit plugin scoped to auth routes.
 * 5 requests per minute per IP address.
 */
export const authRateLimit: FastifyPluginAsync = async (app) => {
  await app.register(rateLimit, {
    max: 5,
    timeWindow: "1 minute",
    keyGenerator: (request) => request.ip,
    errorResponseBuilder: () => ({
      statusCode: 429,
      error: "Too Many Requests",
      message: "Rate limit exceeded. Please try again later.",
    }),
  });
};
