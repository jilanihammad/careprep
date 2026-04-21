"use client";

import { use } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys, staleTimes } from "@/lib/query-keys";
import { ChecklistContainer } from "@/features/checklist";
import { Spinner } from "@/components/ui/spinner";
import type { Session } from "@careprep/shared";

interface PatientDetailPageProps {
  params: Promise<{ patientId: string }>;
}

export default function PatientDetailPage({ params }: PatientDetailPageProps) {
  const { patientId } = use(params);

  const { data: sessions, isLoading } = useQuery({
    queryKey: queryKeys.sessions.byPatient(patientId),
    queryFn: () => apiClient<Session[]>(`/api/v1/sessions?patientId=${patientId}&status=active`),
    staleTime: staleTimes.sessions,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Link
          href="/patients"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[hsl(var(--muted-foreground))] transition-colors hover:text-[hsl(var(--foreground))]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Patients
        </Link>
        <div className="flex min-h-[300px] items-center justify-center">
          <div className="text-center">
            <Spinner size="lg" />
            <p className="mt-3 text-sm text-[hsl(var(--muted-foreground))]">Loading checklist...</p>
          </div>
        </div>
      </div>
    );
  }

  const activeSession = sessions?.[0];

  if (!activeSession) {
    return (
      <div className="space-y-4">
        <Link
          href="/patients"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[hsl(var(--muted-foreground))] transition-colors hover:text-[hsl(var(--foreground))]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Patients
        </Link>
        <div className="hero-panel flex min-h-[320px] items-center justify-center rounded-[1.8rem]">
          <div className="text-center">
            <p className="font-heading text-2xl font-medium text-[hsl(var(--foreground))]">
              No active session for this patient
            </p>
            <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">
              Start a new prep from the patient list.
            </p>
            <Link
              href="/patients"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[linear-gradient(135deg,hsl(var(--primary)),hsl(var(--clinical)))] px-5 py-3 text-sm font-semibold text-white shadow-glow"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Patient List
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Link
        href="/patients"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[hsl(var(--muted-foreground))] transition-colors hover:text-[hsl(var(--foreground))]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Patients
      </Link>
      <ChecklistContainer sessionId={activeSession.id} />
    </div>
  );
}
