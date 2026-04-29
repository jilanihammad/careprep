import fp from "fastify-plugin";
import type { FastifyPluginAsync } from "fastify";
import { globalEventBus } from "../events/event-bus.js";
import { AuditAction } from "../modules/audit/types/audit.types.js";

/**
 * Route patterns that touch PHI data.
 * Maps URL pattern to the audit action + entity type.
 */
const PHI_ROUTE_PATTERNS: Array<{
  method: string;
  pattern: RegExp;
  action: AuditAction;
  entityType: string;
  extractEntityId: (url: string) => string;
}> = [
  {
    method: "GET",
    pattern: /^\/api\/v1\/patients\/([^/]+)$/,
    action: AuditAction.VIEW_PATIENT,
    entityType: "Patient",
    extractEntityId: (url) => url.match(/\/patients\/([^/]+)/)?.[1] ?? "unknown",
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/sessions\/([^/]+)$/,
    action: AuditAction.VIEW_SESSION,
    entityType: "Session",
    extractEntityId: (url) => url.match(/\/sessions\/([^/]+)/)?.[1] ?? "unknown",
  },
  {
    method: "POST",
    pattern: /^\/api\/v1\/sessions\/?$/,
    action: AuditAction.CREATE_SESSION,
    entityType: "Session",
    extractEntityId: () => "new",
  },
  {
    method: "PUT|PATCH",
    pattern: /^\/api\/v1\/sessions\/([^/]+)$/,
    action: AuditAction.UPDATE_SESSION,
    entityType: "Session",
    extractEntityId: (url) => url.match(/\/sessions\/([^/]+)/)?.[1] ?? "unknown",
  },
  {
    method: "POST",
    pattern: /^\/api\/v1\/sessions\/([^/]+)\/extract-responses$/,
    action: AuditAction.UPDATE_SESSION,
    entityType: "Session",
    extractEntityId: (url) => url.match(/\/sessions\/([^/]+)/)?.[1] ?? "unknown",
  },
  {
    method: "PUT",
    pattern: /^\/api\/v1\/sessions\/([^/]+)\/summary\/provider-response$/,
    action: AuditAction.UPDATE_SESSION,
    entityType: "Session",
    extractEntityId: (url) => url.match(/\/sessions\/([^/]+)/)?.[1] ?? "unknown",
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/sessions\/([^/]+)\/summary$/,
    action: AuditAction.VIEW_SESSION,
    entityType: "Session",
    extractEntityId: (url) => url.match(/\/sessions\/([^/]+)/)?.[1] ?? "unknown",
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/sessions\/([^/]+)\/task-suggestions$/,
    action: AuditAction.VIEW_SESSION,
    entityType: "Session",
    extractEntityId: (url) => url.match(/\/sessions\/([^/]+)/)?.[1] ?? "unknown",
  },
  {
    method: "GET|POST",
    pattern: /^\/api\/v1\/tasks\/?$/,
    action: AuditAction.UPDATE_SESSION,
    entityType: "FollowUpTask",
    extractEntityId: () => "task-list",
  },
  {
    method: "PATCH|POST",
    pattern: /^\/api\/v1\/tasks\/([^/]+)(?:\/complete|\/cancel)?$/,
    action: AuditAction.UPDATE_SESSION,
    entityType: "FollowUpTask",
    extractEntityId: (url) => url.match(/\/tasks\/([^/]+)/)?.[1] ?? "unknown",
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/priorities$/,
    action: AuditAction.VIEW_PATIENT,
    entityType: "ShiftPriority",
    extractEntityId: () => "priority-list",
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/facilities\/([^/]+)\/analytics\/unresolved-risk$/,
    action: AuditAction.VIEW_PATIENT,
    entityType: "UnresolvedRisk",
    extractEntityId: (url) =>
      url.match(/\/facilities\/([^/]+)\/analytics\/unresolved-risk/)?.[1] ?? "unknown",
  },
];

/**
 * Fastify onResponse hook that emits audit events for PHI-touching requests.
 * Only fires for matching routes with successful responses.
 */
const auditLoggerPlugin: FastifyPluginAsync = async (app) => {
  app.addHook("onResponse", async (request, reply) => {
    if (!request.user) return;
    if (reply.statusCode >= 400) return;

    const url = request.url.split("?")[0] ?? "";
    const method = request.method;

    for (const route of PHI_ROUTE_PATTERNS) {
      const methodMatch = route.method === method || route.method.split("|").includes(method);
      if (methodMatch && route.pattern.test(url)) {
        globalEventBus.emitDomainEvent({
          type: "PHI_ACCESS",
          userId: request.user.sub,
          entityType: route.entityType,
          entityId: route.extractEntityId(url),
          action: route.action,
          ipAddress: request.ip,
          timestamp: new Date(),
          facilityId: request.user.fid,
          userAgent: request.headers["user-agent"],
        });
        break;
      }
    }
  });
};

export const auditLogger = fp(auditLoggerPlugin, { name: "audit-logger" });
