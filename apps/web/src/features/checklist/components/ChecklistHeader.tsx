import { AlertTriangle, User, Stethoscope } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ChecklistHeaderProps } from "../types/checklist.types";

export function ChecklistHeader({
  complaint,
  patientName,
  room,
  mrn,
  hasEmergency,
}: ChecklistHeaderProps) {
  return (
    <div className="space-y-4">
      {/* Patient identity bar */}
      <div className="flex items-start gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[hsl(var(--primary)/0.08)] dark:bg-[hsl(var(--primary)/0.15)]">
          <User className="h-5 w-5 text-[hsl(var(--primary))]" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-xl font-bold text-[hsl(var(--foreground))]">
            {patientName}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-[hsl(var(--muted-foreground))]">
            <span>Room {room}</span>
            <span aria-hidden="true" className="text-[hsl(var(--border))]">&middot;</span>
            <span>{mrn}</span>
          </div>
        </div>
        {hasEmergency && (
          <Badge variant="error" className="flex items-center gap-1.5 animate-fade-in">
            <AlertTriangle className="h-3 w-3" />
            Emergency
          </Badge>
        )}
      </div>

      {/* Chief complaint card */}
      <div className="rounded-xl border-l-4 border-l-clinical bg-clinical-light p-4 dark:border-l-clinical-dark dark:bg-[hsl(174_52%_38%/0.08)]">
        <div className="flex items-center gap-2">
          <Stethoscope className="h-4 w-4 text-clinical dark:text-clinical-dark" />
          <p className="text-xs font-semibold uppercase tracking-wider text-clinical dark:text-clinical-dark">
            Chief Complaint
          </p>
        </div>
        <p className="mt-1.5 font-heading text-base font-semibold text-[hsl(var(--foreground))]">
          {complaint}
        </p>
      </div>
    </div>
  );
}
