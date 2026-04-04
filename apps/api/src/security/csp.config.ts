import type { FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";

/**
 * Content Security Policy headers for HIPAA compliance.
 * Restricts script sources, disables inline scripts, prevents framing.
 */
const cspDirectives = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const cspPlugin: FastifyPluginAsync = async (app) => {
  app.addHook("onSend", async (_request, reply) => {
    void reply.header("Content-Security-Policy", cspDirectives);
    void reply.header("X-Content-Type-Options", "nosniff");
    void reply.header("X-Frame-Options", "DENY");
    void reply.header("X-XSS-Protection", "0");
    void reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
    void reply.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  });
};

export const cspHeaders = fp(cspPlugin, { name: "csp-headers" });
