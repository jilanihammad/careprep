import type { IEHRAdapter } from "../interfaces/ehr-adapter.interface.js";
import type { IEHRCache } from "../interfaces/ehr-cache.interface.js";
import type { EHRQuery, EHRResourceType } from "../types/ehr.types.js";
import type { FreshnessEnvelope, ResourceResult } from "../types/freshness.types.js";
import { RESOURCE_TTL, buildCacheKey, CIRCUIT_BREAKER, RETRY } from "../config/ehr.config.js";
import { globalEventBus } from "../../../events/event-bus.js";

interface CircuitState {
  failures: number[];
  openUntil: number | null;
}

/** Override defaults for testing. */
export interface EHRServiceOptions {
  maxRetryAttempts?: number;
  retryBaseDelayMs?: number;
  circuitFailureThreshold?: number;
  circuitFailureWindowMs?: number;
  circuitHalfOpenDelayMs?: number;
}

/** Orchestrator: routes to adapter, manages cache, emits audit events. */
export class EHRService {
  private circuit: CircuitState = { failures: [], openUntil: null };
  private readonly opts: Required<EHRServiceOptions>;

  constructor(
    private readonly adapter: IEHRAdapter,
    private readonly cache: IEHRCache,
    opts?: EHRServiceOptions,
  ) {
    this.opts = {
      maxRetryAttempts: opts?.maxRetryAttempts ?? RETRY.maxAttempts,
      retryBaseDelayMs: opts?.retryBaseDelayMs ?? RETRY.baseDelayMs,
      circuitFailureThreshold: opts?.circuitFailureThreshold ?? CIRCUIT_BREAKER.failureThreshold,
      circuitFailureWindowMs: opts?.circuitFailureWindowMs ?? CIRCUIT_BREAKER.failureWindowMs,
      circuitHalfOpenDelayMs: opts?.circuitHalfOpenDelayMs ?? CIRCUIT_BREAKER.halfOpenDelayMs,
    };
  }

  async fetchResource<T>(
    query: EHRQuery,
    resourceType: EHRResourceType,
    adapterFn: (q: EHRQuery) => Promise<T>,
  ): Promise<FreshnessEnvelope<T>> {
    const cacheKey = buildCacheKey(query.facilityId, query.patientId, resourceType);
    const ttl = RESOURCE_TTL[resourceType];

    // Try cache first
    const cached = await this.cache.get<{ data: T; fetchedAt: string }>(cacheKey);
    if (cached) {
      const staleAt = new Date(new Date(cached.fetchedAt).getTime() + ttl * 1000).toISOString();
      const isStale = Date.now() > new Date(staleAt).getTime();
      return {
        data: cached.data,
        meta: { fetchedAt: cached.fetchedAt, staleAt, source: "cache", isStale },
      };
    }

    // Circuit breaker check
    this.checkCircuit();

    // Fetch from adapter with retry
    const data = await this.retryFetch(() => adapterFn.call(this.adapter, query));
    this.recordSuccess();

    const fetchedAt = new Date().toISOString();
    const staleAt = new Date(Date.now() + ttl * 1000).toISOString();

    // Persist in cache
    await this.cache.set(cacheKey, { data, fetchedAt }, ttl);

    // Emit audit event
    this.emitAuditEvent(query, resourceType);

    return {
      data,
      meta: { fetchedAt, staleAt, source: "adapter", isStale: false },
    };
  }

  /** Fetch all resources independently. Failures in one don't block others. */
  async fetchAll(query: EHRQuery): Promise<Record<EHRResourceType, ResourceResult<unknown>>> {
    const tasks: Array<[EHRResourceType, Promise<FreshnessEnvelope<unknown>>]> = [
      ["patient", this.fetchResource(query, "patient", this.adapter.getPatient)],
      ["medications", this.fetchResource(query, "medications", this.adapter.getMedications)],
      ["allergies", this.fetchResource(query, "allergies", this.adapter.getAllergies)],
      ["vitals", this.fetchResource(query, "vitals", this.adapter.getVitals)],
      ["labs", this.fetchResource(query, "labs", this.adapter.getLabs)],
      ["conditions", this.fetchResource(query, "conditions", this.adapter.getConditions)],
      ["carePlan", this.fetchResource(query, "carePlan", this.adapter.getCarePlan)],
      [
        "diagnosticReports",
        this.fetchResource(query, "diagnosticReports", this.adapter.getDiagnosticReports),
      ],
      [
        "functionalStatus",
        this.fetchResource(query, "functionalStatus", this.adapter.getFunctionalStatus),
      ],
    ];

    const settled = await Promise.allSettled(tasks.map(([, p]) => p));

    const result = {} as Record<EHRResourceType, ResourceResult<unknown>>;
    for (let i = 0; i < tasks.length; i++) {
      const [type] = tasks[i]!;
      const outcome = settled[i]!;
      if (outcome.status === "fulfilled") {
        result[type] = { ok: true, envelope: outcome.value };
      } else {
        result[type] = { ok: false, error: (outcome.reason as Error).message };
      }
    }
    return result;
  }

  async healthCheck(): Promise<boolean> {
    return this.adapter.healthCheck();
  }

  private checkCircuit(): void {
    const now = Date.now();
    if (this.circuit.openUntil !== null) {
      if (now < this.circuit.openUntil) {
        throw new Error("EHR circuit breaker is open — too many recent failures");
      }
      // Half-open: allow one attempt
      this.circuit.openUntil = null;
      this.circuit.failures = [];
    }
  }

  private recordFailure(): void {
    const now = Date.now();
    this.circuit.failures.push(now);
    // Prune old failures outside the window
    const cutoff = now - this.opts.circuitFailureWindowMs;
    this.circuit.failures = this.circuit.failures.filter((t) => t > cutoff);

    if (this.circuit.failures.length >= this.opts.circuitFailureThreshold) {
      this.circuit.openUntil = now + this.opts.circuitHalfOpenDelayMs;
    }
  }

  private recordSuccess(): void {
    if (this.circuit.failures.length > 0) this.circuit.failures = [];
  }

  _resetCircuit(): void {
    this.circuit = { failures: [], openUntil: null };
  }

  private async retryFetch<T>(fn: () => Promise<T>): Promise<T> {
    let lastError: Error | undefined;
    for (let attempt = 0; attempt < this.opts.maxRetryAttempts; attempt++) {
      try {
        return await fn();
      } catch (err) {
        lastError = err as Error;
        // Don't retry 4xx-class errors
        if (this.isClientError(lastError)) throw lastError;
        if (attempt < this.opts.maxRetryAttempts - 1) {
          const delay = this.opts.retryBaseDelayMs * 2 ** attempt;
          await this.sleep(delay);
        }
      }
    }
    this.recordFailure();
    throw lastError;
  }

  private isClientError(err: Error): boolean {
    const code = (err as Error & { statusCode?: number }).statusCode;
    return code !== undefined && code >= 400 && code < 500;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
  }

  private emitAuditEvent(query: EHRQuery, resourceType: EHRResourceType): void {
    globalEventBus.emitDomainEvent({
      type: "PHI_ACCESS",
      userId: "system",
      entityType: "ehr",
      entityId: query.patientId,
      action: `ehr.fetch.${resourceType}`,
      facilityId: query.facilityId,
      timestamp: new Date(),
    });
  }
}
