"use client";

import Link from "next/link";
import type { ComponentType } from "react";
import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ClipboardList, TimerReset } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useCompletePriorityTask, usePriorities } from "../hooks/usePriorities";

type PriorityFilter = "all" | "overdue" | "urgent" | "blocked" | "tasks";

const FILTERS: Array<{ key: PriorityFilter; label: string }> = [
  { key: "all", label: "All" },
  { key: "overdue", label: "Overdue" },
  { key: "urgent", label: "Urgent" },
  { key: "blocked", label: "Blocked" },
  { key: "tasks", label: "Tasks" },
];

export function PrioritiesContainer() {
  const { data, isLoading, isError, refetch } = usePriorities(24);
  const completeTask = useCompletePriorityTask();
  const [filter, setFilter] = useState<PriorityFilter>("all");
  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const filteredItems = useMemo(
    () =>
      items.filter((item) => {
        if (filter === "all") return true;
        if (filter === "overdue") return item.kind === "overdue_task";
        if (filter === "urgent") return item.kind === "stat_session" || item.kind === "urgent_session";
        if (filter === "blocked") return item.kind === "blocked_readiness";
        return item.kind === "open_task" || item.kind === "overdue_task";
      }),
    [filter, items],
  );

  if (isLoading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (isError) {
    return (
      <section className="hero-panel rounded-[1.8rem] p-6 text-center">
        <h2 className="font-heading text-3xl font-semibold">Priorities unavailable</h2>
        <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">
          CarePrep could not load the current shift priorities.
        </p>
        <Button className="mt-4" onClick={() => void refetch()}>
          Retry
        </Button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-4 tablet:grid-cols-3">
        <PriorityStat label="Overdue tasks" value={data?.counts.overdueTasks ?? 0} icon={TimerReset} />
        <PriorityStat label="Urgent sessions" value={data?.counts.urgentSessions ?? 0} icon={AlertTriangle} />
        <PriorityStat label="Blocked prep" value={data?.counts.blockedPrep ?? 0} icon={ClipboardList} />
      </section>

      <section className="rounded-[1.8rem] border border-[hsl(var(--border)/0.86)] bg-[hsl(var(--card)/0.78)] p-5 shadow-card">
        <div className="flex flex-col gap-3 tablet:flex-row tablet:items-end tablet:justify-between">
          <div>
            <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
              Needs action now
            </p>
            <h2 className="mt-2 font-heading text-3xl font-semibold">Shift priorities</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[hsl(var(--muted-foreground))]">
              Deterministic work queue from overdue tasks, urgent prep, blocked readiness, and
              recent high-risk condition-change work. This is not a clinical acuity score.
            </p>
          </div>
          <Badge variant="info">As of {data ? new Date(data.asOf).toLocaleTimeString() : "--"}</Badge>
        </div>

        <div className="mt-5 flex flex-wrap gap-2" aria-label="Priority filters">
          {FILTERS.map((option) => (
            <Button
              key={option.key}
              type="button"
              size="sm"
              variant={filter === option.key ? "primary" : "outline"}
              onClick={() => setFilter(option.key)}
            >
              {option.label}
            </Button>
          ))}
        </div>

        {items.length === 0 ? (
          <div className="mt-5 rounded-[1.3rem] border border-dashed border-[hsl(var(--border))] p-6 text-center">
            <p className="font-heading text-2xl font-semibold">Quiet shift</p>
            <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">
              No overdue tasks, urgent sessions, or blocked prep currently need attention.
            </p>
            <div className="mt-4 flex justify-center gap-3">
              <Button asChild variant="outline">
                <Link href="/patients">Open roster</Link>
              </Button>
              <Button asChild>
                <Link href="/checklists">Open checklists</Link>
              </Button>
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="mt-5 rounded-[1.3rem] border border-dashed border-[hsl(var(--border))] p-6 text-center">
            <p className="font-heading text-2xl font-semibold">No matching priorities</p>
            <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">
              Try a broader filter to see the current shift queue.
            </p>
          </div>
        ) : (
          <ol className="mt-5 space-y-3">
            {filteredItems.map((item) => (
              <li key={item.id} className="rounded-[1.2rem] border border-[hsl(var(--border)/0.8)] bg-[hsl(var(--background)/0.62)] p-4">
                <div className="flex flex-col gap-3 tablet:flex-row tablet:items-center tablet:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={item.severity === "stat" || item.severity === "urgent" ? "error" : "warning"}>
                        #{item.rank} {item.severity}
                      </Badge>
                      <span className="font-semibold">
                        {item.patient.name} {item.patient.room ? `· Room ${item.patient.room}` : ""}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-[hsl(var(--foreground))]">{item.reasons.join("; ")}</p>
                    <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                      {item.dueAt ? `Due ${new Date(item.dueAt).toLocaleString()}` : `Created ${new Date(item.createdAt).toLocaleString()}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {item.task?.id ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => completeTask.mutate(item.task!.id)}
                        disabled={completeTask.isPending}
                        className="gap-2"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Complete
                      </Button>
                    ) : null}
                    <Button asChild size="sm">
                      <Link href={item.primaryAction.href}>{item.primaryAction.label}</Link>
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function PriorityStat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-[1.4rem] border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.82)] p-4 shadow-card">
      <p className="flex items-center gap-2 text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
        <Icon className="h-4 w-4" />
        {label}
      </p>
      <p className="mt-3 font-heading text-3xl font-semibold">{value}</p>
    </div>
  );
}
