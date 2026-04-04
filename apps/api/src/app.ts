import Fastify from "fastify";
import cors from "@fastify/cors";
import { healthRoutes } from "./routes/health.js";
import { authModule } from "./modules/auth/index.js";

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

  // Plugins
  app.register(cors, {
    origin: process.env.NODE_ENV === "production" ? false : true,
  });

  // Routes
  app.register(healthRoutes);

  // Module plugins
  app.register(authModule, { prefix: "/api/v1/auth" });
  // app.register(patientModule, { prefix: '/api/v1/patients' });
  // etc.

  return app;
}
