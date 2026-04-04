/**
 * Fallback service — circuit breaker + deterministic fallback selection.
 *
 * Each provider has its own breaker. After `failureThreshold` consecutive failures,
 * the breaker opens and the provider is skipped for `cooldownMs`.
 */

interface CircuitState {
  failures: number;
  openedAt: number | null;
}

export interface FallbackConfig {
  failureThreshold: number;
  cooldownMs: number;
}

export class FallbackService {
  private readonly breakers = new Map<string, CircuitState>();
  private readonly config: FallbackConfig;

  constructor(config: FallbackConfig) {
    this.config = config;
  }

  /**
   * Check if a provider's circuit breaker is open (should be skipped).
   */
  isOpen(provider: string): boolean {
    const state = this.breakers.get(provider);
    if (!state || state.openedAt === null) return false;

    const elapsed = Date.now() - state.openedAt;
    if (elapsed >= this.config.cooldownMs) {
      // Cooldown expired — half-open: reset and allow retry
      this.reset(provider);
      return false;
    }
    return true;
  }

  /**
   * Record a failure for a provider. Opens circuit after threshold.
   */
  recordFailure(provider: string): void {
    const state = this.breakers.get(provider) ?? { failures: 0, openedAt: null };
    state.failures += 1;
    if (state.failures >= this.config.failureThreshold) {
      state.openedAt = Date.now();
    }
    this.breakers.set(provider, state);
  }

  /**
   * Record a success — resets failure count.
   */
  recordSuccess(provider: string): void {
    this.reset(provider);
  }

  /**
   * Reset a provider's circuit breaker.
   */
  reset(provider: string): void {
    this.breakers.set(provider, { failures: 0, openedAt: null });
  }

  /**
   * Get the current failure count for a provider.
   */
  getFailureCount(provider: string): number {
    return this.breakers.get(provider)?.failures ?? 0;
  }

  /**
   * Select the next available provider from the fallback chain.
   * Returns null if all providers are circuit-broken.
   */
  selectProvider(chain: string[]): string | null {
    for (const provider of chain) {
      if (!this.isOpen(provider)) return provider;
    }
    return null;
  }
}
