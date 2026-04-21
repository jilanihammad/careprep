"use client";

import { BarChart3 } from "lucide-react";
import { useAdminStore } from "../stores/admin.store";
import { useAnalytics } from "../hooks/useAnalytics";
import { StatsCard } from "../components/StatsCard";
import { AnalyticsWidget } from "../components/AnalyticsWidget";
import { DateRangeSelector } from "../components/DateRangeSelector";
import type {
  TimeSeriesPoint,
  ComplaintEntry,
  BlockerEntry,
  PeakHourEntry,
} from "../types/admin.types";

/** Placeholder bar for chart-like display of time series data */
function TimeSeriesPlaceholder({ data }: { data: TimeSeriesPoint[] }) {
  if (data.length === 0) return null;
  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="flex items-end gap-1" role="img" aria-label="Call volume over time">
      {data.map((point) => (
        <div key={point.date} className="flex flex-1 flex-col items-center gap-1">
          <div
            className="w-full rounded-t bg-[hsl(var(--primary))]"
            style={{ height: `${(point.value / max) * 120}px`, minHeight: "2px" }}
          />
          <span className="text-[10px] text-[hsl(var(--muted-foreground))]">
            {point.date.slice(5)}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Sorted complaint list */
function ComplaintList({ items }: { items: ComplaintEntry[] }) {
  return (
    <ol className="space-y-2">
      {items.map((item, i) => (
        <li key={item.label} className="flex items-center justify-between text-sm">
          <span className="text-[hsl(var(--foreground))]">
            {i + 1}. {item.label}
          </span>
          <span className="font-medium text-[hsl(var(--foreground))]">{item.count}</span>
        </li>
      ))}
    </ol>
  );
}

/** Peak hours grid */
function PeakHoursList({ items }: { items: PeakHourEntry[] }) {
  if (items.length === 0) return null;
  const max = Math.max(...items.map((h) => h.count), 1);

  return (
    <div className="grid grid-cols-6 gap-2">
      {items.map((entry) => {
        const intensity = Math.round((entry.count / max) * 100);
        const label = `${String(entry.hour).padStart(2, "0")}:00`;
        return (
          <div
            key={entry.hour}
            className="flex flex-col items-center rounded-[1rem] border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.76)] p-2"
            title={`${label} — ${entry.count} calls`}
          >
            <span className="text-xs font-medium text-[hsl(var(--muted-foreground))]">{label}</span>
            <span className="text-lg font-bold text-[hsl(var(--foreground))]">{entry.count}</span>
            <div className="mt-1 h-1 w-full rounded-full bg-[hsl(var(--muted))]">
              <div
                className="h-1 rounded-full bg-[hsl(var(--primary))]"
                style={{ width: `${intensity}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Blocker list with severity indicator */
function BlockerList({ items }: { items: BlockerEntry[] }) {
  const severityColor = {
    low: "bg-[hsl(var(--warning)/0.65)]",
    medium: "bg-[hsl(var(--accent))]",
    high: "bg-[hsl(var(--danger))]",
  } as const;

  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2 text-sm">
          <span
            className={`inline-block h-2 w-2 rounded-full ${severityColor[item.severity]}`}
            aria-label={`${item.severity} severity`}
          />
          <span className="flex-1 text-[hsl(var(--foreground))]">{item.label}</span>
          <span className="font-medium text-[hsl(var(--foreground))]">{item.count}</span>
        </li>
      ))}
    </ul>
  );
}

export function AdminDashboardContainer() {
  const { dateRange, setDateRange } = useAdminStore();
  const { data, isLoading, isError, refetch } = useAnalytics(dateRange);

  return (
    <div className="space-y-6">
      <section className="hero-panel rounded-[1.8rem] p-5 tablet:p-6">
        <div className="flex flex-col gap-4 desktop:flex-row desktop:items-end desktop:justify-between">
          <div className="max-w-2xl">
            <span className="eyebrow">
              <BarChart3 className="h-3.5 w-3.5" />
              Admin insights
            </span>
            <h2 className="mt-4 text-3xl font-semibold text-[hsl(var(--foreground))] tablet:text-4xl">
              See throughput, blockers, and prep quality without leaving the app.
            </h2>
            <p className="mt-3 text-base leading-7 text-[hsl(var(--muted-foreground))]">
              Monitor completion performance, complaint volume, and operational bottlenecks across
              the facility from a single analytics surface.
            </p>
          </div>

          <div className="rounded-[1.4rem] border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.82)] p-2 shadow-card">
            <DateRangeSelector value={dateRange} onChange={setDateRange} />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2 desktop:grid-cols-4">
        <StatsCard
          label="Completion Rate"
          value={data ? `${data.completionRate}%` : "--"}
          trend={data && data.completionRate >= 80 ? "up" : "flat"}
          trendLabel={data ? `${data.completionRate}% of calls completed` : undefined}
        />
        <StatsCard
          label="Avg Prep Time"
          value={data ? `${data.averagePrepTimeMinutes} min` : "--"}
        />
        <StatsCard
          label="Total Complaints"
          value={data ? data.topComplaints.reduce((s, c) => s + c.count, 0) : "--"}
        />
        <StatsCard
          label="Blockers"
          value={data ? data.missingInfoBlockers.length : "--"}
          trend={data && data.missingInfoBlockers.length > 3 ? "down" : "flat"}
        />
      </div>

      {/* Widgets grid */}
      <div className="grid grid-cols-1 gap-4 desktop:grid-cols-2">
        <AnalyticsWidget
          title="Call Volume Over Time"
          isLoading={isLoading}
          isError={isError}
          isEmpty={!data?.callVolume.length}
          onRetry={() => void refetch()}
        >
          {data && <TimeSeriesPlaceholder data={data.callVolume} />}
        </AnalyticsWidget>

        <AnalyticsWidget
          title="Top Complaints"
          isLoading={isLoading}
          isError={isError}
          isEmpty={!data?.topComplaints.length}
          onRetry={() => void refetch()}
        >
          {data && <ComplaintList items={data.topComplaints} />}
        </AnalyticsWidget>

        <AnalyticsWidget
          title="Peak Hours"
          isLoading={isLoading}
          isError={isError}
          isEmpty={!data?.peakHours?.length}
          onRetry={() => void refetch()}
        >
          {data?.peakHours && <PeakHoursList items={data.peakHours} />}
        </AnalyticsWidget>

        <AnalyticsWidget
          title="Missing-Info Blockers"
          isLoading={isLoading}
          isError={isError}
          isEmpty={!data?.missingInfoBlockers.length}
          onRetry={() => void refetch()}
          className="desktop:col-span-2"
        >
          {data && <BlockerList items={data.missingInfoBlockers} />}
        </AnalyticsWidget>
      </div>
    </div>
  );
}
