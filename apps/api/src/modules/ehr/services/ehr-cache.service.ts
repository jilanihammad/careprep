import type { IEHRCache } from "../interfaces/ehr-cache.interface.js";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * In-memory EHR cache with per-resource TTLs.
 * Swap for Redis-backed implementation when REDIS_URL is available.
 */
export class EHRCacheService implements IEHRCache {
  private store = new Map<string, CacheEntry<unknown>>();

  async get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async invalidate(key: string): Promise<void> {
    this.store.delete(key);
  }

  /** Exposed for testing only. */
  _clear(): void {
    this.store.clear();
  }
}
