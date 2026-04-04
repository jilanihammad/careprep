import { describe, it, expect, vi, beforeEach } from "vitest";
import { MockEHRAdapter } from "../adapters/mock.adapter.js";
import { EHRCacheService } from "../services/ehr-cache.service.js";
import { EHRService } from "../services/ehr.service.js";
import { createEHRAdapter } from "../adapters/adapter.factory.js";
import type { IEHRAdapter } from "../interfaces/ehr-adapter.interface.js";
import type { EHRQuery } from "../types/ehr.types.js";

const QUERY: EHRQuery = { facilityId: "fac-001", patientId: "pat-001" };

// ============================
// Mock Adapter — fixture data
// ============================
describe("MockEHRAdapter", () => {
  let adapter: MockEHRAdapter;

  beforeEach(() => {
    adapter = new MockEHRAdapter();
  });

  it("returns patient demographics", async () => {
    const patient = await adapter.getPatient(QUERY);
    expect(patient.id).toBe("pat-001");
    expect(patient.mrn).toBe("MRN-78432");
    expect(patient.firstName).toBe("Margaret");
    expect(patient.lastName).toBe("Thompson");
    expect(patient.facilityId).toBe("fac-001");
  });

  it("returns medications from FHIR fixture", async () => {
    const meds = await adapter.getMedications(QUERY);
    expect(meds.length).toBe(4);
    expect(meds[0]!.name).toContain("Metoprolol");
    expect(meds[0]!.status).toBe("active");
  });

  it("returns allergies from FHIR fixture", async () => {
    const allergies = await adapter.getAllergies(QUERY);
    expect(allergies.length).toBe(2);
    expect(allergies[0]!.substance).toBe("Penicillin");
    expect(allergies[1]!.substance).toBe("Latex");
  });

  it("returns vitals from FHIR fixture", async () => {
    const vitals = await adapter.getVitals(QUERY);
    expect(vitals.length).toBe(5);
    const bp = vitals.find((v) => v.type === "Blood Pressure");
    expect(bp).toBeDefined();
    expect(bp!.value).toBe(138);
  });

  it("returns labs from FHIR fixture", async () => {
    const labs = await adapter.getLabs(QUERY);
    expect(labs.length).toBe(6);
    const glucose = labs.find((l) => l.testName === "Glucose");
    expect(glucose).toBeDefined();
    expect(glucose!.value).toBe(142);
  });

  it("returns conditions", async () => {
    const conditions = await adapter.getConditions(QUERY);
    expect(conditions.length).toBeGreaterThan(0);
    expect(conditions[0]!.display).toContain("Diabetes");
  });

  it("healthCheck returns true", async () => {
    expect(await adapter.healthCheck()).toBe(true);
  });
});

// ============================
// Cache Service
// ============================
describe("EHRCacheService", () => {
  let cache: EHRCacheService;

  beforeEach(() => {
    cache = new EHRCacheService();
  });

  it("set/get roundtrip", async () => {
    await cache.set("key1", { value: 42 }, 60);
    const result = await cache.get<{ value: number }>("key1");
    expect(result).toEqual({ value: 42 });
  });

  it("returns null for missing key", async () => {
    expect(await cache.get("nope")).toBeNull();
  });

  it("invalidate removes entry", async () => {
    await cache.set("key1", "hello", 60);
    await cache.invalidate("key1");
    expect(await cache.get("key1")).toBeNull();
  });

  it("expired entry returns null", async () => {
    // TTL of 0 seconds means already expired by the time we read
    await cache.set("expiring", "data", 0);
    // Advance time slightly
    vi.useFakeTimers();
    vi.advanceTimersByTime(1);
    expect(await cache.get("expiring")).toBeNull();
    vi.useRealTimers();
  });
});

// ============================
// Freshness Envelope
// ============================
describe("FreshnessEnvelope via EHRService", () => {
  let service: EHRService;
  let cache: EHRCacheService;

  beforeEach(() => {
    cache = new EHRCacheService();
    service = new EHRService(new MockEHRAdapter(), cache);
  });

  it("fresh data has source=adapter and isStale=false", async () => {
    const result = await service.fetchResource(QUERY, "vitals", new MockEHRAdapter().getVitals);
    expect(result.meta.source).toBe("adapter");
    expect(result.meta.isStale).toBe(false);
    expect(result.meta.fetchedAt).toBeDefined();
    expect(result.meta.staleAt).toBeDefined();
  });

  it("cached data has source=cache", async () => {
    // First fetch populates cache
    await service.fetchResource(QUERY, "vitals", new MockEHRAdapter().getVitals);
    // Second fetch should hit cache
    const result = await service.fetchResource(QUERY, "vitals", new MockEHRAdapter().getVitals);
    expect(result.meta.source).toBe("cache");
  });

  it("marks data as stale when past TTL", async () => {
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(now);

    await service.fetchResource(QUERY, "vitals", new MockEHRAdapter().getVitals);

    // Advance past 5-minute vitals TTL
    vi.setSystemTime(now + 6 * 60 * 1000);

    // Manually insert a stale cache entry (cache itself expired, but let's test meta logic)
    // We need to seed the cache directly with old fetchedAt
    const cacheKey = "ehr:v1:fac-001:pat-001:vitals";
    const oldFetchedAt = new Date(now).toISOString();
    await cache.set(cacheKey, { data: [], fetchedAt: oldFetchedAt }, 999999);

    const result = await service.fetchResource(QUERY, "vitals", new MockEHRAdapter().getVitals);
    expect(result.meta.source).toBe("cache");
    expect(result.meta.isStale).toBe(true);

    vi.useRealTimers();
  });
});

// ============================
// Circuit Breaker
// ============================
describe("Circuit Breaker", () => {
  let service: EHRService;
  let failingAdapter: IEHRAdapter;

  /** No retries, no backoff delay — just test the circuit logic. */
  const testOpts = { maxRetryAttempts: 1, retryBaseDelayMs: 0 };

  beforeEach(() => {
    failingAdapter = {
      getPatient: vi.fn().mockRejectedValue(new Error("EHR down")),
      getMedications: vi.fn().mockRejectedValue(new Error("EHR down")),
      getAllergies: vi.fn().mockRejectedValue(new Error("EHR down")),
      getVitals: vi.fn().mockRejectedValue(new Error("EHR down")),
      getLabs: vi.fn().mockRejectedValue(new Error("EHR down")),
      getConditions: vi.fn().mockRejectedValue(new Error("EHR down")),
      getCarePlan: vi.fn().mockRejectedValue(new Error("EHR down")),
      getDiagnosticReports: vi.fn().mockRejectedValue(new Error("EHR down")),
      getFunctionalStatus: vi.fn().mockRejectedValue(new Error("EHR down")),
      healthCheck: vi.fn().mockResolvedValue(false),
    };
    const cache = new EHRCacheService();
    service = new EHRService(failingAdapter, cache, testOpts);
  });

  it("opens after 5 failures within the window", async () => {
    // Trigger 5 failures
    for (let i = 0; i < 5; i++) {
      await expect(
        service.fetchResource(QUERY, "vitals", failingAdapter.getVitals),
      ).rejects.toThrow("EHR down");
    }

    // 6th attempt should be blocked by circuit breaker
    await expect(service.fetchResource(QUERY, "vitals", failingAdapter.getVitals)).rejects.toThrow(
      "circuit breaker is open",
    );
  });

  it("resets after timeout (half-open)", async () => {
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(now);

    // Trigger 5 failures to open circuit
    for (let i = 0; i < 5; i++) {
      await expect(
        service.fetchResource(QUERY, "vitals", failingAdapter.getVitals),
      ).rejects.toThrow("EHR down");
    }

    // Verify circuit is open
    await expect(service.fetchResource(QUERY, "vitals", failingAdapter.getVitals)).rejects.toThrow(
      "circuit breaker is open",
    );

    // Advance past half-open delay (60s)
    vi.setSystemTime(now + 61_000);

    // Should allow one attempt (half-open) — adapter still fails
    await expect(service.fetchResource(QUERY, "vitals", failingAdapter.getVitals)).rejects.toThrow(
      "EHR down",
    );

    vi.useRealTimers();
  });
});

// ============================
// Partial-Load
// ============================
describe("Partial-Load (fetchAll)", () => {
  it("returns successful resources even when one fails", async () => {
    const mock = new MockEHRAdapter();
    const adapter: IEHRAdapter = {
      getPatient: mock.getPatient.bind(mock),
      getMedications: vi.fn().mockRejectedValue(new Error("Meds API down")),
      getAllergies: mock.getAllergies.bind(mock),
      getVitals: mock.getVitals.bind(mock),
      getLabs: mock.getLabs.bind(mock),
      getConditions: mock.getConditions.bind(mock),
      getCarePlan: mock.getCarePlan.bind(mock),
      getDiagnosticReports: mock.getDiagnosticReports.bind(mock),
      getFunctionalStatus: mock.getFunctionalStatus.bind(mock),
      healthCheck: mock.healthCheck.bind(mock),
    };
    const cache = new EHRCacheService();
    const service = new EHRService(adapter, cache, { maxRetryAttempts: 1, retryBaseDelayMs: 0 });

    const results = await service.fetchAll(QUERY);

    // Vitals should succeed
    expect(results.vitals.ok).toBe(true);
    if (results.vitals.ok) {
      expect(results.vitals.envelope.data).toBeDefined();
    }

    // Medications should fail
    expect(results.medications.ok).toBe(false);
    if (!results.medications.ok) {
      expect(results.medications.error).toContain("Meds API down");
    }
  });
});

// ============================
// Adapter Factory
// ============================
describe("Adapter Factory", () => {
  it("creates mock adapter by default", () => {
    const original = process.env.EHR_ADAPTER;
    delete process.env.EHR_ADAPTER;
    const adapter = createEHRAdapter();
    expect(adapter).toBeInstanceOf(MockEHRAdapter);
    if (original !== undefined) process.env.EHR_ADAPTER = original;
  });

  it("throws for unknown adapter", () => {
    const original = process.env.EHR_ADAPTER;
    process.env.EHR_ADAPTER = "cerner";
    expect(() => createEHRAdapter()).toThrow('Unknown EHR adapter: "cerner"');
    if (original !== undefined) {
      process.env.EHR_ADAPTER = original;
    } else {
      delete process.env.EHR_ADAPTER;
    }
  });
});
