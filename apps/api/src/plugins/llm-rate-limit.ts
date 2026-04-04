import rateLimit from "@fastify/rate-limit";
import fp from "fastify-plugin";
import type { FastifyPluginAsync } from "fastify";
import { rateLimitTiers } from "../security/rate-limit.config.js";

/**
 * LLM generation rate-limit plugin — applies the LLM tier (10/min/user) to generation routes.
 * Prevents cost abuse and excessive AI resource consumption.
 */
const llmRateLimitPlugin: FastifyPluginAsync = async (app) => {
  await app.register(rateLimit, {
    max: rateLimitTiers.llmGeneration.max,
    timeWindow: rateLimitTiers.llmGeneration.timeWindow,
    nameSpace: "llm-gen-",
    hook: "onRequest",
    keyGenerator: (request) => {
      return request.user?.sub ?? request.ip;
    },
    allowList: [],
    errorResponseBuilder: () => ({
      statusCode: 429,
      error: "Too Many Requests",
      message: "Generation rate limit exceeded. Please try again later.",
    }),
  });
};

export const llmRateLimit = fp(llmRateLimitPlugin, { name: "llm-rate-limit" });
