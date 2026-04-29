import Fastify from "fastify";
import cors from "@fastify/cors";
import { healthRoutes } from "./routes/health.js";
import { authModule } from "./modules/auth/index.js";
import { buildAuditModule } from "./modules/audit/index.js";
import { buildPatientModule } from "./modules/patient/index.js";
import { errorHandler } from "./plugins/error-handler.js";
import { auditLogger } from "./plugins/audit-logger.js";
import { cspHeaders } from "./security/csp.config.js";
import { buildCorsOptions } from "./security/cors.config.js";
import { buildAuthenticatePlugin } from "./plugins/authenticate.js";
import { JwtService } from "./modules/auth/services/jwt.service.js";
import { InMemoryTokenDenylist } from "./plugins/token-denylist.js";
import { phiRateLimit } from "./plugins/phi-rate-limit.js";
import { ehrModule } from "./modules/ehr/index.js";
import { questionBankModule } from "./modules/question-bank/index.js";
import { llmModule } from "./modules/llm/index.js";
import { buildReadinessModule } from "./modules/readiness/index.js";
import { buildSummaryModule } from "./modules/summary/index.js";
import { buildSessionModule } from "./modules/session/index.js";
import { buildAnalyticsModule } from "./modules/analytics/index.js";
import { buildBillingModule } from "./modules/billing/index.js";
import { buildTaskModule } from "./modules/tasks/index.js";
import { buildPriorityModule } from "./modules/priorities/index.js";

export function buildApp() {
  const app = Fastify({
    logger: {
      level: process.env.NODE_ENV === "production" ? "info" : "debug",
      transport:
        process.env.NODE_ENV !== "production"
          ? { target: "pino-pretty", options: { colorize: true } }
          : undefined,
    },
  });

  // Global error handler (fail-closed for audit/encryption)
  app.register(errorHandler);

  // Security headers (CSP, HSTS, X-Frame-Options)
  app.register(cspHeaders);

  // CORS (uses security config)
  app.register(cors, buildCorsOptions());

  // Audit logger (onResponse hook for PHI-touching routes)
  app.register(auditLogger);

  // Routes
  app.register(healthRoutes);

  // Module plugins
  app.register(ehrModule);
  app.register(authModule, { prefix: "/api/v1/auth" });

  // Audit module — build authenticate plugin for audit routes
  const jwtSecret = process.env.JWT_SECRET ?? "dev-secret-change-me";
  const jwtService = new JwtService({ secret: jwtSecret });
  const tokenDenylist = new InMemoryTokenDenylist();
  const authenticatePlugin = buildAuthenticatePlugin(jwtService, tokenDenylist);
  app.register(buildAuditModule(authenticatePlugin), { prefix: "/api/v1/audit" });

  // Question bank module — must register BEFORE session so decorations are available.
  // Registered at root (no prefix) so questionSelectionService decoration is visible
  // to child scopes. The module applies its own /api/v1 prefix to routes internally.
  app.register(questionBankModule);

  // LLM orchestration module — must register BEFORE session so decorations are available
  app.register(llmModule);

  // PHI rate limit — applies to patient and session routes (60/min/user)
  app.register(async (scope) => {
    await scope.register(phiRateLimit);
    await scope.register(buildPatientModule(authenticatePlugin), { prefix: "/api/v1" });
    await scope.register(buildSessionModule(authenticatePlugin), { prefix: "/api/v1" });
    await scope.register(buildTaskModule(authenticatePlugin), { prefix: "/api/v1" });
    await scope.register(buildPriorityModule(authenticatePlugin), { prefix: "/api/v1" });
  });

  // Readiness module — deterministic evaluation, no LLM
  app.register(async (scope) => {
    await scope.register(phiRateLimit);
    await scope.register(buildReadinessModule(authenticatePlugin), { prefix: "/api/v1" });
  });

  // Summary module — PHI read/write routes, with route-level LLM limit for generation.
  app.register(async (scope) => {
    await scope.register(phiRateLimit);
    await scope.register(buildSummaryModule(authenticatePlugin, app.llmService), {
      prefix: "/api/v1",
    });
  });

  // Analytics & Telemetry module — async telemetry writes, analytics queries
  app.register(async (scope) => {
    await scope.register(phiRateLimit);
    await scope.register(buildAnalyticsModule(authenticatePlugin), { prefix: "/api/v1" });
  });

  // Billing module — Stripe checkout, portal, webhooks, feature gating
  app.register(buildBillingModule(authenticatePlugin), { prefix: "/api/v1" });

  return app;
}
