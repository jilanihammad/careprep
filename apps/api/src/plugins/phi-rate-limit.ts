import rateLimit from "@fastify/rate-limit";
import fp from "fastify-plugin";
import type { FastifyPluginAsync } from "fastify";
import { rateLimitTiers } from "../security/rate-limit.config.js";

/**
 * PHI rate-limit plugin — applies the PHI tier (60/min/user) to patient and session routes.
 * Prevents bulk extraction of protected health information.
 */
const phiRateLimitPlugin: FastifyPluginAsync = async (app) => {
  await app.register(rateLimit, {
    max: rateLimitTiers.phiRead.max,
    timeWindow: rateLimitTiers.phiRead.timeWindow,
    nameSpace: "phi-read-",
    hook: "onRequest",
    keyGenerator: (request) => {
      return request.user?.sub ?? request.ip;
    },
    allowList: [],
    errorResponseBuilder: () => ({
      statusCode: 429,
      error: "Too Many Requests",
      message: "PHI access rate limit exceeded. Please try again later.",
    }),
  });
};

export const phiRateLimit = fp(phiRateLimitPlugin, { name: "phi-rate-limit" });
