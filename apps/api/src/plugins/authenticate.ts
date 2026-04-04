import fp from "fastify-plugin";
import type { FastifyPluginAsync } from "fastify";
import { UnauthorizedError } from "@careprep/shared";
import type {
  IJwtService,
  ITokenDenylist,
} from "../modules/auth/interfaces/auth-service.interface.js";

declare module "fastify" {
  interface FastifyRequest {
    user: { sub: string; role: string; fid: string; iat: number; exp: number };
  }
}

export function buildAuthenticatePlugin(
  jwtService: IJwtService,
  tokenDenylist: ITokenDenylist,
): FastifyPluginAsync {
  const plugin: FastifyPluginAsync = async (app) => {
    app.addHook("preHandler", async (request) => {
      const authHeader = request.headers.authorization;
      if (!authHeader?.startsWith("Bearer ")) {
        throw new UnauthorizedError("Missing or invalid Authorization header");
      }

      const token = authHeader.slice(7);

      // Check denylist
      const denied = await tokenDenylist.has(token);
      if (denied) {
        throw new UnauthorizedError("Token has been revoked");
      }

      try {
        const payload = jwtService.verifyAccess(token);
        request.user = payload;
      } catch {
        throw new UnauthorizedError("Invalid or expired token");
      }
    });
  };

  return fp(plugin, { name: "authenticate" });
}
