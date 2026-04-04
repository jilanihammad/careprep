import { Users } from "lucide-react";
import { PatientCard } from "./PatientCard";
import type { PatientListProps } from "../types/patient.types";

function PatientListSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="Loading patients">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="h-20 animate-pulse rounded-lg border border-gray-200 bg-gray-100 dark:border-gray-700 dark:bg-gray-800"
        />
      ))}
      <span className="sr-only">Loading patients</span>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <Users className="h-12 w-12 text-gray-300 dark:text-gray-600" />
      <p className="text-base font-medium text-gray-500 dark:text-gray-400">No patients found</p>
      <p className="text-sm text-gray-400 dark:text-gray-500">
        Try adjusting your search or check back later.
      </p>
    </div>
  );
}

export function PatientList({ patients, isLoading, onContinuePrep }: PatientListProps) {
  if (isLoading) return <PatientListSkeleton />;
  if (patients.length === 0) return <EmptyState />;

  return (
    <div className="space-y-3">
      {patients.map((patient) => (
        <PatientCard key={patient.id} {...patient} onContinuePrep={onContinuePrep} />
      ))}
    </div>
  );
}
