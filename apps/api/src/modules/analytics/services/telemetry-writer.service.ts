import type { TelemetryEvent } from "../types/analytics.types.js";
import type { IAnalyticsRepository } from "../interfaces/analytics-repository.interface.js";
import {
  TELEMETRY_FLUSH_INTERVAL_MS,
  TELEMETRY_MAX_QUEUE_SIZE,
} from "../config/analytics.config.js";

/**
 * Async telemetry event writer.
 *
 * Buffers events in an in-memory queue and flushes to the repository
 * every 5 seconds or when 100 events accumulate — whichever comes first.
 *
 * **Failure never blocks requests**: flush errors are logged but swallowed.
 */
export class TelemetryWriterService {
  private queue: TelemetryEvent[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private flushing = false;
  private logger: { error: (msg: string, ctx?: unknown) => void };

  constructor(
    private readonly repo: IAnalyticsRepository,
    logger?: { error: (msg: string, ctx?: unknown) => void },
  ) {
    this.logger = logger ?? { error: console.error };
  }

  /** Start the periodic flush timer. */
  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.flush();
    }, TELEMETRY_FLUSH_INTERVAL_MS);
    // Prevent timer from holding the process open
    if (this.timer && typeof this.timer === "object" && "unref" in this.timer) {
      this.timer.unref();
    }
  }

  /** Stop the timer and flush any remaining events. */
  async stop(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    await this.flush();
  }

  /** Enqueue a telemetry event. Non-blocking. */
  enqueue(event: TelemetryEvent): void {
    this.queue.push(event);
    if (this.queue.length >= TELEMETRY_MAX_QUEUE_SIZE) {
      void this.flush();
    }
  }

  /** Flush the queue to the repository. */
  async flush(): Promise<void> {
    if (this.flushing || this.queue.length === 0) return;

    this.flushing = true;
    const batch = this.queue.splice(0);

    try {
      await this.repo.insertTelemetryBatch(batch);
    } catch (err: unknown) {
      // Failure never blocks requests — log and move on
      this.logger.error("Telemetry flush failed", err);
    } finally {
      this.flushing = false;
    }
  }

  /** Visible for testing. */
  get queueLength(): number {
    return this.queue.length;
  }
}
