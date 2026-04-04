import type { FastifyRequest, FastifyReply, HookHandlerDoneFunction } from "fastify";
import { ValidationError } from "@careprep/shared";
import { globalEventBus } from "../events/event-bus.js";

/**
 * Break-the-glass emergency access middleware.
 * Requires:
 *   - X-Emergency-Access: true header
 *   - X-Emergency-Reason header (mandatory, non-empty)
 *
 * When activated:
 *   - Emits EMERGENCY_ACCESS domain event with enhanced audit flag
 *   - Decorates request with emergency context for downstream handlers
 *
 * Usage: add as preHandler on routes that support emergency access.
 */
export function emergencyAccess(entityType: string) {
  return function emergencyAccessHandler(
    request: FastifyRequest,
    _reply: FastifyReply,
    done: HookHandlerDoneFunction,
  ) {
    const headerValue = request.headers["x-emergency-access"];
    if (headerValue !== "true") {
      done();
      return;
    }

    const reason = request.headers["x-emergency-reason"];
    if (!reason || (typeof reason === "string" && reason.trim().length === 0)) {
      done(new ValidationError("Emergency access requires a reason via X-Emergency-Reason header"));
      return;
    }

    const reasonStr = Array.isArray(reason) ? (reason[0] ?? "") : reason;

    // Extract entity ID from route params
    const params = request.params as Record<string, string> | undefined;
    const entityId = params?.id ?? params?.patientId ?? "unknown";

    // Emit emergency access event for enhanced audit
    globalEventBus.emitDomainEvent({
      type: "EMERGENCY_ACCESS",
      userId: request.user.sub,
      entityType,
      entityId,
      reason: reasonStr,
      ipAddress: request.ip,
      timestamp: new Date(),
      facilityId: request.user.fid,
    });

    // Decorate request so downstream can know about emergency access
    (request as EmergencyAccessRequest).emergencyAccess = {
      enabled: true,
      reason: reasonStr,
    };

    done();
  };
}

export interface EmergencyAccessContext {
  enabled: boolean;
  reason: string;
}

export interface EmergencyAccessRequest extends FastifyRequest {
  emergencyAccess?: EmergencyAccessContext;
}
