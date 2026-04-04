"use client";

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
            className="w-full rounded-t bg-blue-500 dark:bg-blue-400"
            style={{ height: `${(point.value / max) * 120}px`, minHeight: "2px" }}
          />
          <span className="text-[10px] text-gray-400">{point.date.slice(5)}</span>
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
          <span className="text-gray-700 dark:text-gray-300">
            {i + 1}. {item.label}
          </span>
          <span className="font-medium text-gray-900 dark:text-gray-100">{item.count}</span>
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
            className="flex flex-col items-center rounded-md border border-gray-200 p-2 dark:border-gray-700"
            title={`${label} — ${entry.count} calls`}
          >
            <span className="text-xs font-medium text-gray-700 dark:text-gray-300">{label}</span>
            <span className="text-lg font-bold text-gray-900 dark:text-gray-100">
              {entry.count}
            </span>
            <div className="mt-1 h-1 w-full rounded-full bg-gray-200 dark:bg-gray-700">
              <div
                className="h-1 rounded-full bg-blue-500 dark:bg-blue-400"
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
    low: "bg-yellow-400 dark:bg-yellow-500",
    medium: "bg-orange-400 dark:bg-orange-500",
    high: "bg-red-500 dark:bg-red-600",
  } as const;

  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2 text-sm">
          <span
            className={`inline-block h-2 w-2 rounded-full ${severityColor[item.severity]}`}
            aria-label={`${item.severity} severity`}
          />
          <span className="flex-1 text-gray-700 dark:text-gray-300">{item.label}</span>
          <span className="font-medium text-gray-900 dark:text-gray-100">{item.count}</span>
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
      <div className="flex flex-col gap-4 tablet:flex-row tablet:items-center tablet:justify-between">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Analytics</h1>
        <DateRangeSelector value={dateRange} onChange={setDateRange} />
      </div>

      {/* Top stats row */}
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
