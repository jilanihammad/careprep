import type { FastifyRequest, FastifyReply, HookHandlerDoneFunction } from "fastify";
import { ForbiddenError, UnauthorizedError } from "@careprep/shared";
import { UserRole } from "@careprep/db";
import { authEventBus } from "../modules/auth/events/event-bus.js";

const ROLE_HIERARCHY: Record<string, number> = {
  [UserRole.NURSE]: 1,
  [UserRole.CHARGE_NURSE]: 2,
  [UserRole.FACILITY_ADMIN]: 3,
  [UserRole.SUPER_ADMIN]: 4,
};

/**
 * Returns a Fastify preHandler that enforces:
 * 1. User role meets the minimum required level
 * 2. User has access to the facility referenced in the request
 *
 * @param minRoles - Array of roles that are allowed (any of them sufficient)
 */
export function authorize(minRoles: UserRole[]) {
  const minLevel = Math.min(...minRoles.map((r) => ROLE_HIERARCHY[r] ?? 0));

  return function rbacHandler(
    request: FastifyRequest,
    _reply: FastifyReply,
    done: HookHandlerDoneFunction,
  ) {
    const user = request.user;
    if (!user) {
      done(new UnauthorizedError("Authentication required"));
      return;
    }

    const userLevel = ROLE_HIERARCHY[user.role] ?? 0;
    if (userLevel < minLevel) {
      authEventBus.emitAuthEvent({
        type: "AUTH_ROLE_CHECK",
        userId: user.sub,
        requiredRoles: minRoles,
        granted: false,
        timestamp: new Date(),
      });
      done(new ForbiddenError("Insufficient role permissions"));
      return;
    }

    // Facility scope guard: if request includes a facilityId, it must match user's fid
    // SUPER_ADMIN bypasses facility check
    if (user.role !== UserRole.SUPER_ADMIN) {
      const facilityId = extractFacilityId(request);
      if (facilityId && facilityId !== user.fid) {
        authEventBus.emitAuthEvent({
          type: "AUTH_ROLE_CHECK",
          userId: user.sub,
          requiredRoles: minRoles,
          granted: false,
          timestamp: new Date(),
        });
        done(new ForbiddenError("Access denied for this facility"));
        return;
      }
    }

    authEventBus.emitAuthEvent({
      type: "AUTH_ROLE_CHECK",
      userId: user.sub,
      requiredRoles: minRoles,
      granted: true,
      timestamp: new Date(),
    });

    done();
  };
}

function extractFacilityId(request: FastifyRequest): string | undefined {
  // Check params, query, body for facilityId
  const params = request.params as Record<string, string> | undefined;
  if (params?.facilityId) return params.facilityId;

  const query = request.query as Record<string, string> | undefined;
  if (query?.facilityId) return query.facilityId;

  const body = request.body as Record<string, string> | undefined;
  if (body?.facilityId) return body.facilityId;

  return undefined;
}

export { ROLE_HIERARCHY };
