import { AlertTriangle, PencilLine, User, Stethoscope } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ChecklistHeaderProps } from "../types/checklist.types";

export function ChecklistHeader({
  complaint,
  patientName,
  room,
  mrn,
  hasEmergency,
  onEditComplaint,
  isUpdatingComplaint,
}: ChecklistHeaderProps) {
  return (
    <div className="hero-panel space-y-5 rounded-[1.8rem] p-5 tablet:p-6">
      <div className="flex flex-col gap-4 tablet:flex-row tablet:items-start tablet:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[1.3rem] bg-[hsl(var(--primary-soft))] shadow-card">
            <User className="h-6 w-6 text-[hsl(var(--primary))]" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
              Active prep session
            </p>
            <h1 className="mt-2 font-heading text-3xl font-semibold text-[hsl(var(--foreground))]">
              {patientName}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[hsl(var(--muted-foreground))]">
              <span className="rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.82)] px-3 py-1.5">
                Room {room}
              </span>
              <span className="rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.82)] px-3 py-1.5">
                {mrn}
              </span>
            </div>
          </div>
        </div>
        {hasEmergency && (
          <Badge variant="error" className="flex items-center gap-1.5 self-start animate-fade-in">
            <AlertTriangle className="h-3 w-3" />
            Emergency
          </Badge>
        )}
      </div>

      <div className="rounded-[1.5rem] border border-[hsl(var(--border))] bg-[linear-gradient(135deg,hsl(var(--primary-soft)),hsl(var(--card)))] p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Stethoscope className="h-4 w-4 text-[hsl(var(--clinical))]" />
            <p className="text-xs font-semibold uppercase tracking-wider text-[hsl(var(--clinical))]">
              Chief Complaint
            </p>
          </div>
          {onEditComplaint ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onEditComplaint}
              disabled={isUpdatingComplaint}
              className="gap-1.5"
            >
              <PencilLine className="h-3.5 w-3.5" />
              {isUpdatingComplaint ? "Updating..." : "Change complaint"}
            </Button>
          ) : null}
        </div>
        <p className="mt-3 font-heading text-2xl font-semibold text-[hsl(var(--foreground))]">
          {complaint}
        </p>
      </div>
    </div>
  );
}
