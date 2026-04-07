"use client";

import Link from "next/link";
import { FileText } from "lucide-react";
import { useSessions } from "@/features/checklist/hooks/useSessions";
import { Spinner } from "@/components/ui/spinner";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format-date";

export default function SummariesPage() {
  const { data: sessions, isLoading } = useSessions({ status: "completed" });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[hsl(var(--foreground))]">
          Completed Summaries
        </h1>
        <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
          Finished prep sessions with SBAR handoff summaries
        </p>
      </div>

      {isLoading ? (
        <div className="flex min-h-[300px] items-center justify-center">
          <div className="text-center">
            <Spinner size="lg" />
            <p className="mt-3 text-sm text-[hsl(var(--muted-foreground))]">
              Loading summaries...
            </p>
          </div>
        </div>
      ) : !sessions || sessions.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[hsl(var(--muted))]">
            <FileText className="h-7 w-7 text-[hsl(var(--muted-foreground))]" />
          </div>
          <p className="font-heading text-base font-semibold text-[hsl(var(--foreground))]">
            No completed summaries yet
          </p>
          <p className="text-sm text-[hsl(var(--muted-foreground))]">
            Summaries appear here after completing a prep checklist.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sessions.map((session) => (
            <Link
              key={session.id}
              href={`/sessions/${session.id}/summary`}
              className="block rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-4 shadow-card transition-all hover:shadow-card-hover"
            >
              <div className="flex items-center justify-between">
                <div className="min-w-0 flex-1">
                  <p className="font-heading font-semibold text-[hsl(var(--foreground))]">
                    {session.patientName ?? "Unknown Patient"}
                  </p>
                  <p className="mt-0.5 text-sm text-[hsl(var(--muted-foreground))]">
                    {session.chiefComplaintText}
                  </p>
                  {session.summaryText && (
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[hsl(var(--muted-foreground))]">
                      {session.summaryText.slice(0, 180)}...
                    </p>
                  )}
                </div>
                <div className="ml-4 flex shrink-0 flex-col items-end gap-1.5">
                  <Badge variant="success">Completed</Badge>
                  {session.completedAt && (
                    <span className="text-xs text-[hsl(var(--muted-foreground))]">
                      {formatDate(session.completedAt)}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
