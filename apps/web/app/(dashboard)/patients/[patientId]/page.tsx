"use client";

import { use } from "react";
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
      <div className="flex min-h-[400px] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  const activeSession = sessions?.[0];

  if (!activeSession) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <p className="text-sm text-gray-500 dark:text-gray-400">
          No active session for this patient.
        </p>
      </div>
    );
  }

  return <ChecklistContainer sessionId={activeSession.id} />;
}
