/** In-memory response cache with TTL for LLM call deduplication. */

import { createHash } from "node:crypto";

interface CacheEntry<T> {
  data: T;
  provider: string;
  model: string;
  tokensUsed: number;
  expiresAt: number;
}

export class LLMCacheService {
  private readonly cache = new Map<string, CacheEntry<unknown>>();
  private readonly ttlMs: number;

  constructor(ttlMs = 15 * 60 * 1000) {
    this.ttlMs = ttlMs;
  }

  /** Build a deterministic cache key from prompt version + category + context. */
  buildKey(promptVersion: string, complaintCategory: string, context: unknown): string {
    const raw = `${promptVersion}:${complaintCategory}:${JSON.stringify(context)}`;
    return createHash("sha256").update(raw).digest("hex");
  }

  get<T>(key: string): CacheEntry<T> | undefined {
    const entry = this.cache.get(key) as CacheEntry<T> | undefined;
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return undefined;
    }
    return entry;
  }

  set<T>(key: string, data: T, provider: string, model: string, tokensUsed: number): void {
    this.cache.set(key, {
      data,
      provider,
      model,
      tokensUsed,
      expiresAt: Date.now() + this.ttlMs,
    });
  }

  get size(): number {
    return this.cache.size;
  }

  clear(): void {
    this.cache.clear();
  }
}
