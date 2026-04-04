import type { ITokenDenylist } from "../modules/auth/interfaces/auth-service.interface.js";
import { authEventBus } from "../modules/auth/events/event-bus.js";

const DENYLIST_PREFIX = "token:deny:";

/**
 * Redis-backed token denylist for revoked access tokens.
 * TTL matches the remaining token expiry so entries auto-clean.
 */
export class RedisTokenDenylist implements ITokenDenylist {
  constructor(
    private readonly redis: {
      set: (...args: unknown[]) => Promise<unknown>;
      get: (key: string) => Promise<string | null>;
    },
  ) {}

  async add(token: string, ttlSeconds: number): Promise<void> {
    await this.redis.set(`${DENYLIST_PREFIX}${token}`, "1", "EX", ttlSeconds);
    authEventBus.emitAuthEvent({
      type: "AUTH_REVOCATION",
      userId: "system",
      reason: "Token added to denylist",
      timestamp: new Date(),
    });
  }

  async has(token: string): Promise<boolean> {
    const result = await this.redis.get(`${DENYLIST_PREFIX}${token}`);
    return result !== null;
  }
}

/** In-memory denylist for testing / when Redis is unavailable */
export class InMemoryTokenDenylist implements ITokenDenylist {
  private readonly store = new Map<string, number>();

  async add(token: string, ttlSeconds: number): Promise<void> {
    this.store.set(token, Date.now() + ttlSeconds * 1000);
    authEventBus.emitAuthEvent({
      type: "AUTH_REVOCATION",
      userId: "system",
      reason: "Token added to denylist",
      timestamp: new Date(),
    });
  }

  async has(token: string): Promise<boolean> {
    const expiry = this.store.get(token);
    if (!expiry) return false;
    if (Date.now() > expiry) {
      this.store.delete(token);
      return false;
    }
    return true;
  }
}
