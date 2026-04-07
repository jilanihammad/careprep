import { Users } from "lucide-react";
import { PatientCard } from "./PatientCard";
import type { PatientListProps } from "../types/patient.types";

function PatientListSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="Loading patients">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="h-20 animate-pulse rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted))]"
          style={{ animationDelay: `${i * 75}ms` }}
        />
      ))}
      <span className="sr-only">Loading patients</span>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[hsl(var(--muted))]">
        <Users className="h-7 w-7 text-[hsl(var(--muted-foreground))]" />
      </div>
      <p className="font-heading text-base font-semibold text-[hsl(var(--foreground))]">
        No patients found
      </p>
      <p className="text-sm text-[hsl(var(--muted-foreground))]">
        Try adjusting your search or check back later.
      </p>
    </div>
  );
}

export function PatientList({ patients, isLoading, onContinuePrep, onStartPrep }: PatientListProps) {
  if (isLoading) return <PatientListSkeleton />;
  if (patients.length === 0) return <EmptyState />;

  return (
    <div className="space-y-3">
      {patients.map((patient) => (
        <PatientCard
          key={patient.id}
          {...patient}
          onContinuePrep={onContinuePrep}
          onStartPrep={onStartPrep}
        />
      ))}
    </div>
  );
}
