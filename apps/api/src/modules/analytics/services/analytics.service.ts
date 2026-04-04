import type { IAnalyticsService } from "../interfaces/analytics-service.interface.js";
import type { IAnalyticsRepository } from "../interfaces/analytics-repository.interface.js";
import type { TelemetryWriterService } from "./telemetry-writer.service.js";
import type {
  AnalyticsQuery,
  AnalyticsResult,
  MetricBucket,
  TelemetryEvent,
} from "../types/analytics.types.js";

/**
 * Analytics service — query orchestration with graceful degradation.
 *
 * - Aggregates call volume, completion rate, avg prep time, top complaints, repeat-session rate.
 * - Delegates telemetry writes to the TelemetryWriterService (non-blocking).
 * - On DB timeout, returns a structured error rather than a generic 500.
 */
export class AnalyticsService implements IAnalyticsService {
  constructor(
    private readonly repo: IAnalyticsRepository,
    private readonly telemetryWriter: TelemetryWriterService,
  ) {}

  async query(params: AnalyticsQuery): Promise<AnalyticsResult> {
    try {
      const [rows, topComplaints, repeatRate] = await Promise.all([
        this.repo.aggregateSessions(params),
        this.repo.topComplaints(params, 10),
        this.repo.repeatSessionRate(params),
      ]);

      const callVolume: MetricBucket[] = rows.map((r) => ({
        period: r.period,
        value: r.total,
      }));

      const completionRate: MetricBucket[] = rows.map((r) => ({
        period: r.period,
        value: r.total > 0 ? r.completed / r.total : 0,
      }));

      const avgPrepTimeSeconds: MetricBucket[] = rows.map((r) => ({
        period: r.period,
        value: r.completed > 0 ? r.totalDurationSeconds / r.completed : 0,
      }));

      return {
        facilityId: params.facilityId,
        from: params.from.toISOString(),
        to: params.to.toISOString(),
        granularity: params.granularity,
        shift: params.shift,
        callVolume,
        completionRate,
        avgPrepTimeSeconds,
        topComplaints,
        repeatSessionRate: repeatRate,
      };
    } catch (err: unknown) {
      // Graceful degradation: structured error for DB timeouts
      if (isTimeoutError(err)) {
        throw new AnalyticsTimeoutError("Analytics query timed out. Please narrow date range.");
      }
      throw err;
    }
  }

  async exportCsv(params: AnalyticsQuery): Promise<string> {
    const result = await this.query(params);

    const header = "Period,Call Volume,Completion Rate,Avg Prep Time (seconds)";
    const rows = result.callVolume.map((cv, i) => {
      const cr = result.completionRate[i]?.value ?? 0;
      const apt = result.avgPrepTimeSeconds[i]?.value ?? 0;
      return `${cv.period},${cv.value},${(cr * 100).toFixed(1)}%,${apt.toFixed(0)}`;
    });

    const complaintsHeader = "\nTop Complaints\nCategory,Count";
    const complaintRows = result.topComplaints.map((c) => `${c.label},${c.count}`);

    const summary = `\nRepeat Session Rate,${(result.repeatSessionRate * 100).toFixed(1)}%`;

    return [header, ...rows, complaintsHeader, ...complaintRows, summary].join("\n");
  }

  recordTelemetryEvent(event: TelemetryEvent): void {
    this.telemetryWriter.enqueue(event);
  }
}

/**
 * Structured error for analytics timeout — returns 504 instead of 500.
 */
export class AnalyticsTimeoutError extends Error {
  readonly statusCode = 504;
  constructor(message: string) {
    super(message);
    this.name = "AnalyticsTimeoutError";
  }
}

function isTimeoutError(err: unknown): boolean {
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes("timeout") ||
      msg.includes("canceling statement due to statement timeout") ||
      msg.includes("timed out")
    );
  }
  return false;
}
