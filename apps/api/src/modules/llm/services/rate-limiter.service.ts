/** Per-facility rate limiting and token-cost ceiling for LLM calls. */

interface WindowEntry {
  timestamps: number[];
  tokenCounts: { ts: number; tokens: number }[];
}

export interface RateLimitResult {
  allowed: boolean;
  reason?: string;
}

const CALLS_PER_MINUTE = 60;
const COST_PER_1K_TOKENS = 0.01;
const MAX_HOURLY_COST = 50; // $50/hr ceiling
const MAX_HOURLY_TOKENS = (MAX_HOURLY_COST / COST_PER_1K_TOKENS) * 1000; // 5,000,000

export class RateLimiterService {
  private readonly windows = new Map<string, WindowEntry>();
  private lastCleanup = Date.now();
  private readonly cleanupIntervalMs = 5 * 60 * 1000; // 5 min

  checkRateLimit(facilityId: string): RateLimitResult {
    this.maybeCleanup();
    const now = Date.now();
    const entry = this.getOrCreate(facilityId);

    // Sliding window: count calls in last 60s
    const oneMinAgo = now - 60_000;
    entry.timestamps = entry.timestamps.filter((ts) => ts > oneMinAgo);
    if (entry.timestamps.length >= CALLS_PER_MINUTE) {
      return {
        allowed: false,
        reason: `Rate limit exceeded: ${CALLS_PER_MINUTE} calls/min per facility`,
      };
    }

    // Token cost ceiling: accumulate tokens in last hour
    const oneHourAgo = now - 3_600_000;
    entry.tokenCounts = entry.tokenCounts.filter((e) => e.ts > oneHourAgo);
    const totalTokens = entry.tokenCounts.reduce((sum, e) => sum + e.tokens, 0);
    if (totalTokens >= MAX_HOURLY_TOKENS) {
      return {
        allowed: false,
        reason: `Cost ceiling exceeded: $${MAX_HOURLY_COST}/hr per facility`,
      };
    }

    return { allowed: true };
  }

  /** Record a completed call for rate tracking. */
  recordCall(facilityId: string, tokensUsed: number): void {
    const now = Date.now();
    const entry = this.getOrCreate(facilityId);
    entry.timestamps.push(now);
    entry.tokenCounts.push({ ts: now, tokens: tokensUsed });
  }

  private getOrCreate(facilityId: string): WindowEntry {
    let entry = this.windows.get(facilityId);
    if (!entry) {
      entry = { timestamps: [], tokenCounts: [] };
      this.windows.set(facilityId, entry);
    }
    return entry;
  }

  private maybeCleanup(): void {
    const now = Date.now();
    if (now - this.lastCleanup < this.cleanupIntervalMs) return;
    this.lastCleanup = now;

    const oneHourAgo = now - 3_600_000;
    for (const [key, entry] of this.windows) {
      entry.timestamps = entry.timestamps.filter((ts) => ts > now - 60_000);
      entry.tokenCounts = entry.tokenCounts.filter((e) => e.ts > oneHourAgo);
      if (entry.timestamps.length === 0 && entry.tokenCounts.length === 0) {
        this.windows.delete(key);
      }
    }
  }
}
