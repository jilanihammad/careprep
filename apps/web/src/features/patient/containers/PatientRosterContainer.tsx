"use client";

import { useRouter } from "next/navigation";
import { useAuth } from "@/providers/auth-provider";
import { ErrorBoundary } from "@/components/error-boundary";
import { PatientList } from "../components/PatientList";
import { PatientSearch } from "../components/PatientSearch";
import { usePatients } from "../hooks/usePatients";
import { usePatientSearch } from "../hooks/usePatientSearch";

export function PatientRosterContainer() {
  const { user } = useAuth();
  const router = useRouter();
  const { data: patients, isLoading, error } = usePatients(user?.fid);
  const { query, setQuery, filtered } = usePatientSearch(patients);

  const handleContinuePrep = (sessionId: string) => {
    // Find the patient that owns this session so we navigate to /patients/[patientId]
    const patient = filtered.find((p) => p.activeSessionId === sessionId);
    if (patient) {
      router.push(`/patients/${patient.id}`);
    } else {
      router.push(`/sessions/${sessionId}`);
    }
  };

  if (error) throw error;

  const patientCards = filtered.map((p) => ({
    id: p.id,
    firstName: p.firstName,
    lastName: p.lastName,
    room: p.room,
    mrn: p.mrn,
    activeSessionId: p.activeSessionId,
  }));

  return (
    <ErrorBoundary>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 tablet:flex-row tablet:items-center tablet:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-[hsl(var(--foreground))]">
              Patients
            </h1>
            <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
              {isLoading ? "Loading..." : `${filtered.length} active patients`}
            </p>
          </div>
          <div className="w-full tablet:w-80">
            <PatientSearch value={query} onChange={setQuery} />
          </div>
        </div>

        <PatientList
          patients={patientCards}
          isLoading={isLoading}
          onContinuePrep={handleContinuePrep}
        />
      </div>
    </ErrorBoundary>
  );
}
