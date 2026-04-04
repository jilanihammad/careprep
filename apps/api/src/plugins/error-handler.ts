import fp from "fastify-plugin";
import type { FastifyPluginAsync } from "fastify";
import { AppError } from "@careprep/shared";
import { EncryptionError } from "../security/encryption.service.js";

/**
 * Global error handler.
 * Fail-closed: audit write failures and decryption failures return 503.
 * All other AppErrors return their natural status code.
 */
const errorHandlerPlugin: FastifyPluginAsync = async (app) => {
  app.setErrorHandler(async (error, request, reply) => {
    // Encryption failures -> 503 (fail-closed)
    if (error instanceof EncryptionError) {
      request.log.error({ err: error, url: request.url }, "Encryption failure — returning 503");
      return reply.status(503).send({
        statusCode: 503,
        error: "Service Unavailable",
        message: "A security operation failed. Please try again later.",
      });
    }

    // Audit write failures -> 503 (fail-closed)
    if (error instanceof Error && isAuditWriteError(error)) {
      request.log.error({ err: error, url: request.url }, "Audit write failure — returning 503");
      return reply.status(503).send({
        statusCode: 503,
        error: "Service Unavailable",
        message: "Audit logging is unavailable. Request cannot be processed.",
      });
    }

    // Known application errors
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send(error.toJSON());
    }

    // Fastify validation errors
    if (error instanceof Error && "validation" in error) {
      return reply.status(400).send({
        statusCode: 400,
        error: "Validation Error",
        message: error.message,
      });
    }

    // Unknown errors
    const message = error instanceof Error ? error.message : "An unexpected error occurred";
    request.log.error({ err: error }, "Unhandled error");
    return reply.status(500).send({
      statusCode: 500,
      error: "Internal Server Error",
      message: process.env.NODE_ENV === "production" ? "An unexpected error occurred" : message,
    });
  });
};

/**
 * Detect audit write errors by checking error context.
 * Prisma errors targeting AuditLog table, or errors explicitly marked.
 */
function isAuditWriteError(
  error: Error & { code?: string; meta?: { modelName?: string } },
): boolean {
  // Check if it's a Prisma error on the AuditLog model
  if (error.meta?.modelName === "AuditLog") return true;

  // Check if error message references audit
  if (error.message?.toLowerCase().includes("auditlog")) return true;

  return false;
}

export const errorHandler = fp(errorHandlerPlugin, { name: "error-handler" });
