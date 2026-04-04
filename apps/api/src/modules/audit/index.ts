import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@careprep/db";
import { AuditRepository } from "./repositories/audit.repository.js";
import { AuditService } from "./services/audit.service.js";
import { AuditController } from "./audit.controller.js";
import { buildAuditRoutes } from "./audit.routes.js";
import { globalEventBus } from "../../events/event-bus.js";
import { authEventBus } from "../auth/events/event-bus.js";
import { createAuditEventHandler } from "../../events/handlers/audit.handler.js";
import type { buildAuthenticatePlugin } from "../../plugins/authenticate.js";

/**
 * Audit module Fastify plugin.
 * Registers the audit event handler and audit search routes.
 */
export function buildAuditModule(
  authenticatePlugin: ReturnType<typeof buildAuthenticatePlugin>,
): FastifyPluginAsync {
  return async (app) => {
    // --- DI Wiring ---
    const auditRepo = new AuditRepository(prisma);
    const auditService = new AuditService(auditRepo);
    const controller = new AuditController(auditService);

    // Bridge auth events into the global event bus
    authEventBus.onAuthEvent((event) => {
      globalEventBus.emitDomainEvent(event);
    });

    // Subscribe the audit handler to ALL global domain events
    const auditHandler = createAuditEventHandler(auditService);
    globalEventBus.onDomainEvent((event) => {
      void auditHandler(event);
    });

    // Decorate Fastify with auditService so other modules can use it
    app.decorate("auditService", auditService);

    // Routes
    await app.register(buildAuditRoutes(controller, authenticatePlugin));
  };
}

// Fastify type augmentation
declare module "fastify" {
  interface FastifyInstance {
    auditService: InstanceType<typeof AuditService>;
  }
}
