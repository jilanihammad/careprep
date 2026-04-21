import { Users } from "lucide-react";
import { PatientCard } from "./PatientCard";
import type { PatientListProps } from "../types/patient.types";

function PatientListSkeleton() {
  return (
    <div className="grid gap-4 desktop:grid-cols-2" role="status" aria-label="Loading patients">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="h-56 animate-pulse rounded-[1.6rem] border border-[hsl(var(--border))] bg-[hsl(var(--muted))]"
          style={{ animationDelay: `${i * 75}ms` }}
        />
      ))}
      <span className="sr-only">Loading patients</span>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="hero-panel flex flex-col items-center justify-center gap-4 rounded-[1.8rem] py-20 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-[1.5rem] bg-[hsl(var(--primary-soft))] shadow-card">
        <Users className="h-7 w-7 text-[hsl(var(--muted-foreground))]" />
      </div>
      <p className="font-heading text-2xl font-semibold text-[hsl(var(--foreground))]">
        No patients found
      </p>
      <p className="max-w-md text-sm leading-6 text-[hsl(var(--muted-foreground))]">
        Try adjusting your search or check back later.
      </p>
    </div>
  );
}

export function PatientList({
  patients,
  isLoading,
  onContinuePrep,
  onStartPrep,
}: PatientListProps) {
  if (isLoading) return <PatientListSkeleton />;
  if (patients.length === 0) return <EmptyState />;

  return (
    <div className="grid gap-4 desktop:grid-cols-2">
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
