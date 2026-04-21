/** In-memory response cache with TTL for LLM call deduplication. */

import { createHash } from "node:crypto";
import type { LLMCallResult } from "../types/llm.types.js";

type CacheEntry<T> = Omit<LLMCallResult<T>, "latencyMs" | "cacheHit" | "disclaimer"> & {
  expiresAt: number;
};

type CacheResult<T> = Omit<CacheEntry<T>, "expiresAt">;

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

  get<T>(key: string): CacheResult<T> | undefined {
    const entry = this.cache.get(key) as CacheEntry<T> | undefined;
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return undefined;
    }
    const { expiresAt: _expiresAt, ...value } = entry;
    return value;
  }

  set<T>(
    key: string,
    value: Omit<LLMCallResult<T>, "latencyMs" | "cacheHit" | "disclaimer">,
  ): void {
    this.cache.set(key, {
      ...value,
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
