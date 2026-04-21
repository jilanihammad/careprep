"use client";

import Link from "next/link";
import { Activity, ClipboardList, MoveRight } from "lucide-react";
import { useSessions } from "@/features/checklist/hooks/useSessions";
import { Spinner } from "@/components/ui/spinner";
import { Badge } from "@/components/ui/badge";

export default function ChecklistsPage() {
  const { data: sessions, isLoading } = useSessions({ status: "active" });

  return (
    <div className="space-y-6">
      <section className="hero-panel rounded-[1.8rem] p-5 tablet:p-6">
        <div className="flex flex-col gap-4 desktop:flex-row desktop:items-end desktop:justify-between">
          <div className="max-w-2xl">
            <span className="eyebrow">
              <ClipboardList className="h-3.5 w-3.5" />
              Active checklist queue
            </span>
            <h2 className="mt-4 text-3xl font-semibold text-[hsl(var(--foreground))] tablet:text-4xl">
              Track every in-progress prep session from one queue.
            </h2>
            <p className="mt-3 text-base leading-7 text-[hsl(var(--muted-foreground))]">
              Resume assessments, prioritize ready sessions, and keep handoff work moving without
              hunting through the roster.
            </p>
          </div>

          <div className="rounded-[1.4rem] border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.82)] px-5 py-4 shadow-card">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
              Queue status
            </p>
            <p className="mt-2 flex items-center gap-2 font-heading text-3xl font-semibold text-[hsl(var(--foreground))]">
              <Activity className="h-5 w-5 text-[hsl(var(--clinical))]" />
              {isLoading ? "--" : (sessions?.length ?? 0)}
            </p>
          </div>
        </div>
      </section>

      {isLoading ? (
        <div className="flex min-h-[300px] items-center justify-center">
          <div className="text-center">
            <Spinner size="lg" />
            <p className="mt-3 text-sm text-[hsl(var(--muted-foreground))]">
              Loading checklists...
            </p>
          </div>
        </div>
      ) : !sessions || sessions.length === 0 ? (
        <div className="hero-panel flex flex-col items-center justify-center gap-4 rounded-[1.8rem] py-20 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-[1.5rem] bg-[hsl(var(--primary-soft))] shadow-card">
            <ClipboardList className="h-7 w-7 text-[hsl(var(--muted-foreground))]" />
          </div>
          <p className="font-heading text-2xl font-semibold text-[hsl(var(--foreground))]">
            No active checklists
          </p>
          <p className="max-w-md text-sm leading-6 text-[hsl(var(--muted-foreground))]">
            Start a prep from the{" "}
            <Link
              href="/patients"
              className="font-medium text-[hsl(var(--primary))] hover:underline"
            >
              patient list
            </Link>
            .
          </p>
        </div>
      ) : (
        <div className="grid gap-4 desktop:grid-cols-2">
          {sessions.map((session) => (
            <Link
              key={session.id}
              href={`/sessions/${session.id}`}
              className="hero-panel group block rounded-[1.6rem] p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-card-hover"
            >
              <div className="flex h-full flex-col justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-heading text-2xl font-semibold text-[hsl(var(--foreground))]">
                      {session.patientName ?? "Unknown Patient"}
                    </p>
                    <Badge variant={session.status === "READY" ? "success" : "info"}>
                      {session.status === "READY" ? "Ready" : "In Progress"}
                    </Badge>
                  </div>
                  <p className="mt-2 text-sm font-medium uppercase tracking-[0.18em] text-[hsl(var(--muted-foreground))]">
                    Chief complaint
                  </p>
                  <p className="mt-2 text-base text-[hsl(var(--foreground))]">
                    {session.chiefComplaintText}
                  </p>
                  {session.patientRoom && (
                    <p className="mt-4 text-sm text-[hsl(var(--muted-foreground))]">
                      Room {session.patientRoom} · {session.patientMrn}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-[hsl(var(--border)/0.78)] pt-4 text-sm">
                  <span className="text-[hsl(var(--muted-foreground))]">Open prep workflow</span>
                  <span className="inline-flex items-center gap-2 font-semibold text-[hsl(var(--primary))]">
                    Continue
                    <MoveRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
