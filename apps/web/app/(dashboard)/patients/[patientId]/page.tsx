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
          className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Patients
        </Link>
        <div className="flex min-h-[300px] items-center justify-center">
          <div className="text-center">
            <Spinner size="lg" />
            <p className="mt-3 text-sm text-gray-400 dark:text-gray-500">Loading checklist...</p>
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
          className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Patients
        </Link>
        <div className="flex min-h-[300px] items-center justify-center">
          <div className="text-center">
            <p className="text-base font-medium text-gray-500 dark:text-gray-400">
              No active session for this patient
            </p>
            <p className="mt-1 text-sm text-gray-400 dark:text-gray-500">
              Return to the patient list to start a new prep.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Link
        href="/patients"
        className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Patients
      </Link>
      <ChecklistContainer sessionId={activeSession.id} />
    </div>
  );
}
