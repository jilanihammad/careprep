"use client";

import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { useSessions } from "@/features/checklist/hooks/useSessions";
import { Spinner } from "@/components/ui/spinner";
import { Badge } from "@/components/ui/badge";

export default function ChecklistsPage() {
  const { data: sessions, isLoading } = useSessions({ status: "active" });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[hsl(var(--foreground))]">
          Active Checklists
        </h1>
        <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
          In-progress and ready-for-review prep sessions
        </p>
      </div>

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
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[hsl(var(--muted))]">
            <ClipboardList className="h-7 w-7 text-[hsl(var(--muted-foreground))]" />
          </div>
          <p className="font-heading text-base font-semibold text-[hsl(var(--foreground))]">
            No active checklists
          </p>
          <p className="text-sm text-[hsl(var(--muted-foreground))]">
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
        <div className="space-y-3">
          {sessions.map((session) => (
            <Link
              key={session.id}
              href={`/patients/${session.patientId}`}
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
                  {session.patientRoom && (
                    <p className="mt-0.5 text-xs text-[hsl(var(--muted-foreground))]">
                      Room {session.patientRoom} &middot; {session.patientMrn}
                    </p>
                  )}
                </div>
                <div className="ml-4 shrink-0">
                  <Badge variant={session.status === "READY" ? "success" : "info"}>
                    {session.status === "READY" ? "Ready" : "In Progress"}
                  </Badge>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
