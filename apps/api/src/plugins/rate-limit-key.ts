import { createHash } from "node:crypto";
import type { FastifyRequest } from "fastify";

export function rateLimitKey(request: FastifyRequest): string {
  if (request.user?.sub) return `user:${request.user.sub}`;

  const token = request.headers.authorization?.startsWith("Bearer ")
    ? request.headers.authorization.slice(7)
    : null;
  const subject = token ? decodeJwtSubject(token) : null;
  if (subject) return `user:${subject}`;
  if (token) return `token:${createHash("sha256").update(token).digest("hex")}`;

  return `ip:${request.ip}`;
}

function decodeJwtSubject(token: string): string | null {
  const payload = token.split(".")[1];
  if (!payload) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      sub?: unknown;
    };
    return typeof decoded.sub === "string" && decoded.sub.length > 0 ? decoded.sub : null;
  } catch {
    return null;
  }
}
