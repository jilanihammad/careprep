import { User, ArrowRight, Plus } from "lucide-react";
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
  onContinuePrep,
  onStartPrep,
}: PatientCardProps) {
  return (
    <div className="group rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-4 shadow-card transition-all hover:shadow-card-hover">
      <div className="flex items-center gap-4">
        {/* Avatar */}
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[hsl(var(--primary)/0.08)] dark:bg-[hsl(var(--primary)/0.15)]">
          <User className="h-5 w-5 text-[hsl(var(--primary))]" />
        </div>

        {/* Info */}
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-base font-semibold text-[hsl(var(--foreground))]">
            {lastName}, {firstName}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-[hsl(var(--muted-foreground))]">
            <span data-testid="patient-room">Room {room}</span>
            <span aria-hidden="true" className="text-[hsl(var(--border))]">&middot;</span>
            <span data-testid="patient-mrn">MRN: {mrn}</span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-2.5">
          {activeSessionId ? (
            <>
              <Badge variant="success">Active</Badge>
              <Button
                variant="primary"
                size="sm"
                onClick={() => onContinuePrep?.(activeSessionId)}
                className="min-h-[2.75rem] min-w-[2.75rem]"
              >
                Continue Prep
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onStartPrep?.(id)}
              className="min-h-[2.75rem] min-w-[2.75rem]"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Start Prep
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
