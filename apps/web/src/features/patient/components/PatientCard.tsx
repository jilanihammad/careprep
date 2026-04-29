import { ArrowRight, BedDouble, FolderHeart, Plus, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { PatientCardProps } from "../types/patient.types";

export function PatientCard({
  id,
  firstName,
  lastName,
  room,
  mrn,
  activeSessionId,
  openTaskCount = 0,
  overdueTaskCount = 0,
  onContinuePrep,
  onStartPrep,
}: PatientCardProps) {
  return (
    <div className="group hero-panel rounded-[1.6rem] p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-card-hover">
      <div className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[1.25rem] bg-[hsl(var(--primary-soft))] shadow-card">
              <User className="h-6 w-6 text-[hsl(var(--primary))]" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate font-heading text-2xl font-semibold text-[hsl(var(--foreground))]">
                  {lastName}, {firstName}
                </p>
                <Badge variant={activeSessionId ? "success" : "info"}>
                  {activeSessionId ? "Active prep" : "Ready to start"}
                </Badge>
                {openTaskCount > 0 ? (
                  <Badge variant={overdueTaskCount > 0 ? "error" : "warning"}>
                    {overdueTaskCount > 0
                      ? `${overdueTaskCount} overdue`
                      : `${openTaskCount} follow-up`}
                  </Badge>
                ) : null}
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-sm text-[hsl(var(--muted-foreground))]">
                <span className="inline-flex items-center gap-2 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.82)] px-3 py-1.5">
                  <BedDouble className="h-4 w-4 text-[hsl(var(--clinical))]" />
                  <span data-testid="patient-room">Room {room}</span>
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.82)] px-3 py-1.5">
                  <FolderHeart className="h-4 w-4 text-[hsl(var(--primary))]" />
                  <span data-testid="patient-mrn">MRN: {mrn}</span>
                </span>
              </div>
            </div>
          </div>

          {activeSessionId ? (
            <Badge variant="success" className="hidden tablet:inline-flex">
              Active
            </Badge>
          ) : (
            <Badge variant="info" className="hidden tablet:inline-flex">
              Awaiting prep
            </Badge>
          )}
        </div>

        <div className="flex flex-col gap-3 border-t border-[hsl(var(--border)/0.82)] pt-4 tablet:flex-row tablet:items-center tablet:justify-between">
          <div>
            <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
              Next action
            </p>
            <p className="mt-1 text-sm text-[hsl(var(--foreground))]">
              {activeSessionId
                ? "Continue the current prep session and move it toward summary."
                : "Start a new prep session from the patient roster."}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {activeSessionId ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onContinuePrep?.(activeSessionId)}
                className="gap-2"
              >
                Continue Prep
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onStartPrep?.(id)}
                className="gap-2"
              >
                <Plus className="h-3.5 w-3.5" />
                Start Prep
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
