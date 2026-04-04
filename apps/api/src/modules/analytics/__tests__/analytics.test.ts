import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { AnalyticsService, AnalyticsTimeoutError } from "../services/analytics.service.js";
import { TelemetryWriterService } from "../services/telemetry-writer.service.js";
import { AnalyticsController } from "../analytics.controller.js";
import { analyticsQuerySchema } from "../dtos/analytics-query.dto.js";
import type {
  IAnalyticsRepository,
  SessionAggRow,
} from "../interfaces/analytics-repository.interface.js";
import type { TelemetryEvent, ComplaintCount } from "../types/analytics.types.js";

// ============================
// Test helpers
// ============================

function buildMockRepo(): IAnalyticsRepository {
  return {
    aggregateSessions: vi.fn(),
    topComplaints: vi.fn(),
    repeatSessionRate: vi.fn(),
    insertTelemetryBatch: vi.fn(),
  };
}

function buildMockLogger() {
  return { error: vi.fn() };
}

function makeTelemetryEvent(overrides: Partial<TelemetryEvent> = {}): TelemetryEvent {
  return {
    facilityId: "fac-001",
    userId: "user-001",
    eventType: "PAGE_VIEW",
    payload: { page: "/dashboard" },
    occurredAt: new Date("2025-06-01T12:00:00Z"),
    ...overrides,
  };
}

function makeAggRows(): SessionAggRow[] {
  return [
    { period: "2025-06-01", total: 10, completed: 8, totalDurationSeconds: 4800 },
    { period: "2025-06-02", total: 15, completed: 12, totalDurationSeconds: 7200 },
  ];
}

function makeComplaints(): ComplaintCount[] {
  return [
    { categoryId: "cat-001", label: "Chest Pain", count: 5 },
    { categoryId: "cat-002", label: "Fever", count: 3 },
  ];
}

// ============================
// TelemetryWriterService
// ============================
describe("TelemetryWriterService", () => {
  let repo: IAnalyticsRepository;
  let logger: ReturnType<typeof buildMockLogger>;
  let writer: TelemetryWriterService;

  beforeEach(() => {
    repo = buildMockRepo();
    logger = buildMockLogger();
    writer = new TelemetryWriterService(repo, logger);
  });

  afterEach(async () => {
    await writer.stop();
  });

  it("enqueues events and flushes on demand", async () => {
    const event = makeTelemetryEvent();
    writer.enqueue(event);
    writer.enqueue(makeTelemetryEvent({ eventType: "BUTTON_CLICK" }));

    expect(writer.queueLength).toBe(2);

    await writer.flush();

    expect(writer.queueLength).toBe(0);
    expect(repo.insertTelemetryBatch).toHaveBeenCalledTimes(1);
    expect(repo.insertTelemetryBatch).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ eventType: "PAGE_VIEW" }),
        expect.objectContaining({ eventType: "BUTTON_CLICK" }),
      ]),
    );
  });

  it("auto-flushes when queue reaches 100 events", async () => {
    (repo.insertTelemetryBatch as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

    for (let i = 0; i < 100; i++) {
      writer.enqueue(makeTelemetryEvent({ eventType: `EVT_${i}` }));
    }

    // Give the microtask queue a tick to process the void flush
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(repo.insertTelemetryBatch).toHaveBeenCalled();
  });

  it("swallows flush errors and logs them", async () => {
    (repo.insertTelemetryBatch as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("DB down"));

    writer.enqueue(makeTelemetryEvent());
    await writer.flush();

    // Should not throw
    expect(logger.error).toHaveBeenCalledWith("Telemetry flush failed", expect.any(Error));
    expect(writer.queueLength).toBe(0); // Queue was drained
  });

  it("does not double-flush when already flushing", async () => {
    let resolveFlush: () => void;
    const flushPromise = new Promise<void>((resolve) => {
      resolveFlush = resolve;
    });

    (repo.insertTelemetryBatch as ReturnType<typeof vi.fn>).mockReturnValue(flushPromise);

    writer.enqueue(makeTelemetryEvent());
    const flush1 = writer.flush();

    // Second flush while first is in progress should be a no-op
    writer.enqueue(makeTelemetryEvent({ eventType: "SECOND" }));
    await writer.flush();

    resolveFlush!();
    await flush1;

    // Only one call to insertTelemetryBatch during the lock period
    expect(repo.insertTelemetryBatch).toHaveBeenCalledTimes(1);
  });
});

// ============================
// AnalyticsService — query
// ============================
describe("AnalyticsService", () => {
  let repo: IAnalyticsRepository;
  let writer: TelemetryWriterService;
  let service: AnalyticsService;

  beforeEach(() => {
    repo = buildMockRepo();
    writer = new TelemetryWriterService(repo, buildMockLogger());
    service = new AnalyticsService(repo, writer);

    (repo.aggregateSessions as ReturnType<typeof vi.fn>).mockResolvedValue(makeAggRows());
    (repo.topComplaints as ReturnType<typeof vi.fn>).mockResolvedValue(makeComplaints());
    (repo.repeatSessionRate as ReturnType<typeof vi.fn>).mockResolvedValue(0.15);
  });

  afterEach(async () => {
    await writer.stop();
  });

  it("returns all metric buckets for a date range query", async () => {
    const result = await service.query({
      facilityId: "fac-001",
      from: new Date("2025-06-01"),
      to: new Date("2025-06-02"),
      granularity: "day",
      shift: "all",
    });

    expect(result.facilityId).toBe("fac-001");
    expect(result.callVolume).toHaveLength(2);
    expect(result.callVolume[0]!.value).toBe(10);
    expect(result.completionRate[0]!.value).toBe(0.8); // 8/10
    expect(result.avgPrepTimeSeconds[0]!.value).toBe(600); // 4800/8
    expect(result.topComplaints).toHaveLength(2);
    expect(result.repeatSessionRate).toBe(0.15);
  });

  it("throws AnalyticsTimeoutError on DB timeout", async () => {
    (repo.aggregateSessions as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("canceling statement due to statement timeout"),
    );

    await expect(
      service.query({
        facilityId: "fac-001",
        from: new Date("2025-06-01"),
        to: new Date("2025-06-30"),
        granularity: "day",
        shift: "all",
      }),
    ).rejects.toThrow(AnalyticsTimeoutError);
  });

  it("delegates telemetry events to the writer (non-blocking)", () => {
    const enqueueSpy = vi.spyOn(writer, "enqueue");

    service.recordTelemetryEvent(makeTelemetryEvent());

    expect(enqueueSpy).toHaveBeenCalledTimes(1);
  });
});

// ============================
// CSV export
// ============================
describe("AnalyticsService.exportCsv", () => {
  let repo: IAnalyticsRepository;
  let writer: TelemetryWriterService;
  let service: AnalyticsService;

  beforeEach(() => {
    repo = buildMockRepo();
    writer = new TelemetryWriterService(repo, buildMockLogger());
    service = new AnalyticsService(repo, writer);

    (repo.aggregateSessions as ReturnType<typeof vi.fn>).mockResolvedValue(makeAggRows());
    (repo.topComplaints as ReturnType<typeof vi.fn>).mockResolvedValue(makeComplaints());
    (repo.repeatSessionRate as ReturnType<typeof vi.fn>).mockResolvedValue(0.2);
  });

  afterEach(async () => {
    await writer.stop();
  });

  it("produces CSV with human-readable headers and data rows", async () => {
    const csv = await service.exportCsv({
      facilityId: "fac-001",
      from: new Date("2025-06-01"),
      to: new Date("2025-06-02"),
      granularity: "day",
      shift: "all",
    });

    expect(csv).toContain("Period,Call Volume,Completion Rate,Avg Prep Time (seconds)");
    expect(csv).toContain("2025-06-01,10,80.0%,600");
    expect(csv).toContain("Top Complaints");
    expect(csv).toContain("Chest Pain,5");
    expect(csv).toContain("Repeat Session Rate,20.0%");
  });
});

// ============================
// AnalyticsController — IDOR prevention
// ============================
describe("AnalyticsController — IDOR prevention", () => {
  it("uses facilityId from JWT (user.fid), not from route params", async () => {
    const mockService = {
      query: vi.fn().mockResolvedValue({
        facilityId: "fac-jwt",
        from: "2025-06-01T00:00:00.000Z",
        to: "2025-06-02T00:00:00.000Z",
        granularity: "day",
        shift: "all",
        callVolume: [],
        completionRate: [],
        avgPrepTimeSeconds: [],
        topComplaints: [],
        repeatSessionRate: 0,
      }),
      exportCsv: vi.fn(),
      recordTelemetryEvent: vi.fn(),
    };

    const controller = new AnalyticsController(mockService);

    const mockRequest = {
      user: { sub: "user-001", role: "FACILITY_ADMIN", fid: "fac-jwt", iat: 0, exp: 0 },
      params: { id: "fac-attacker-supplied" }, // should be IGNORED
      query: {
        from: "2025-06-01T00:00:00.000Z",
        to: "2025-06-02T00:00:00.000Z",
        granularity: "day",
        shift: "all",
      },
    } as never;

    const mockReply = {
      send: vi.fn().mockReturnThis(),
    } as never;

    await controller.query(mockRequest, mockReply);

    // The service was called with fac-jwt, NOT fac-attacker-supplied
    expect(mockService.query).toHaveBeenCalledWith(
      expect.objectContaining({ facilityId: "fac-jwt" }),
    );
  });
});

// ============================
// DTO validation
// ============================
describe("analyticsQuerySchema", () => {
  it("parses valid query with defaults", () => {
    const result = analyticsQuerySchema.safeParse({
      from: "2025-06-01T00:00:00.000Z",
      to: "2025-06-30T23:59:59.000Z",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.granularity).toBe("day");
      expect(result.data.shift).toBe("all");
      expect(result.data.from).toBeInstanceOf(Date);
    }
  });

  it("rejects invalid date format", () => {
    const result = analyticsQuerySchema.safeParse({
      from: "not-a-date",
      to: "2025-06-30T23:59:59.000Z",
    });

    expect(result.success).toBe(false);
  });

  it("accepts optional filters", () => {
    const result = analyticsQuerySchema.safeParse({
      from: "2025-06-01T00:00:00.000Z",
      to: "2025-06-30T23:59:59.000Z",
      complaint_category_id: "550e8400-e29b-41d4-a716-446655440000",
      nurse_id: "660e8400-e29b-41d4-a716-446655440000",
    });

    expect(result.success).toBe(true);
  });
});
