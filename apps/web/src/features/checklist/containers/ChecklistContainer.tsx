"use client";

import { useEffect, useCallback, useState, startTransition } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ErrorBoundary } from "@/components/error-boundary";
import { AiTrustNotice } from "@/components/ai-trust-notice";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { useAutosave } from "@/hooks/use-autosave";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { useAuth } from "@/providers/auth-provider";
import { getChecklistTrustState } from "@/lib/ai-trust";
import { ChecklistHeader } from "../components/ChecklistHeader";
import { ChecklistSection } from "../components/ChecklistSection";
import { EmergencyBanner } from "../components/EmergencyBanner";
import { ReadinessStrip } from "../components/ReadinessStrip";
import { useSession } from "../hooks/useSession";
import { useSaveResponses } from "../hooks/useChecklist";
import { useGuardrails } from "../hooks/useGuardrails";
import { useReadiness } from "../hooks/useReadiness";
import { useChecklistStore } from "../stores/checklist.store";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import type { ReadinessState } from "@careprep/shared";

interface ChecklistContainerProps {
  sessionId: string;
}

export function ChecklistContainer({ sessionId }: ChecklistContainerProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, onBeforeLogout } = useAuth();
  const { data: session, isLoading, error } = useSession(sessionId);
  const { data: guardrails } = useGuardrails(sessionId);
  const saveResponses = useSaveResponses();
  const store = useChecklistStore();
  const localReadiness = useReadiness(store.sections, store.responses);
  const [guardrailError, setGuardrailError] = useState<string | null>(null);

  // Initialize store when session data loads
  useEffect(() => {
    if (session?.checklist && session.id !== store.sessionId) {
      store.init(session.id, session.checklist.sections, session.responses?.answers ?? {});
    }
  }, [session, store]);

  const handleSave = useCallback(async () => {
    if (!store.sessionId || !store.dirty) return;
    await saveResponses.mutateAsync({
      sessionId: store.sessionId,
      responses: store.responses,
    });
    store.markSaved();
  }, [store, saveResponses]);

  // Trailing-edge debounced autosave (fires 2s after last change)
  useAutosave(store.responses, handleSave, 2000);

  // Warn before navigating away with unsaved changes
  useUnsavedChanges(store.dirty);

  // Register before-logout callback to flush unsaved data
  useEffect(() => {
    return onBeforeLogout(() => {
      if (store.dirty && store.sessionId) {
        void handleSave();
      }
    });
  }, [onBeforeLogout, store.dirty, store.sessionId, handleSave]);

  // Flush save on unmount to prevent data loss during route changes
  useEffect(() => {
    return () => {
      if (store.dirty && store.sessionId) {
        void handleSave();
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleResponseChange = useCallback(
    (questionId: string, value: unknown) => {
      store.setResponse(questionId, value);
    },
    [store],
  );

  const handleAcknowledgeEmergency = useCallback(() => {
    store.acknowledgeEmergency(user?.sub ?? "unknown", user?.role ?? "nurse");
  }, [store, user]);

  const handleProceedToSummary = useCallback(async () => {
    try {
      if (store.dirty && store.sessionId) {
        await handleSave();
      }

      const latestGuardrails = await queryClient.fetchQuery({
        queryKey: queryKeys.readiness.byChecklist(sessionId),
        queryFn: () => apiClient<ReadinessState>(`/api/v1/sessions/${sessionId}/readiness`),
        staleTime: 0,
      });

      if (latestGuardrails.status === "BLOCKED") {
        setGuardrailError("Complete the blocker items below before opening the summary.");
        return;
      }

      setGuardrailError(null);
      startTransition(() => {
        router.push(`/sessions/${sessionId}/summary`);
      });
    } catch {
      setGuardrailError("Could not refresh guardrails. Save your responses and try again.");
    }
  }, [handleSave, queryClient, router, sessionId, store.dirty, store.sessionId]);

  if (error) throw error;

  if (isLoading || !session) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="text-center">
          <Spinner size="lg" />
          <p className="mt-3 text-sm text-[hsl(var(--muted-foreground))]">Loading checklist...</p>
        </div>
      </div>
    );
  }

  const hasEmergency = session.isEmergency ?? false;
  const checklistTrust = getChecklistTrustState(session.checklist?.runtime);
  const stripStatus = guardrails?.status ?? (localReadiness.ready ? "READY" : "BLOCKED");
  const blockers = guardrails?.blockers?.map((item) => item.label) ?? localReadiness.missingRequired;
  const warnings = guardrails?.warnings?.map((item) => item.label) ?? [];
  const score = guardrails?.score ?? localReadiness.score;
  const maxScore = guardrails?.maxScore ?? localReadiness.maxScore;

  return (
    <ErrorBoundary>
      <div className="space-y-6">
        <ChecklistHeader
          complaint={session.chiefComplaintText}
          patientName={session.patientName ?? `Patient ${session.patientId.slice(0, 8)}`}
          room={session.patientRoom ?? "--"}
          mrn={session.patientMrn ?? "--"}
          hasEmergency={hasEmergency}
        />

        <EmergencyBanner
          visible={hasEmergency && !store.emergencyAcknowledged}
          onAcknowledge={handleAcknowledgeEmergency}
        />

        <ReadinessStrip
          status={stripStatus}
          score={score}
          maxScore={maxScore}
          blockers={blockers}
          warnings={warnings}
          overrideReason={guardrails?.overrideInfo?.reason}
        />

        {checklistTrust ? (
          <AiTrustNotice
            title={checklistTrust.title}
            description={checklistTrust.description}
            tone={checklistTrust.tone}
          />
        ) : null}

        <div className="space-y-4">
          {store.sections.map((section) => (
            <ChecklistSection
              key={section.id}
              id={section.id}
              title={section.title}
              description={section.description}
              defaultOpen={!section.collapsedByDefault}
              questions={section.questions.map((q) => ({
                id: q.id,
                text: q.text,
                type: q.type,
                required: q.required,
                source: q.source,
                provenance: q.provenance,
                options: q.options,
                ehrValue: q.ehrValue,
                value: store.responses[q.id]?.value ?? q.answer ?? "",
                onChange: handleResponseChange,
              }))}
            />
          ))}
        </div>

        <div className="flex items-center justify-between rounded-[1.5rem] border border-[hsl(var(--border)/0.84)] bg-[hsl(var(--card)/0.72)] px-5 py-4 shadow-card">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.18em] text-[hsl(var(--muted-foreground))]">
              {store.dirty
                ? "Unsaved changes..."
                : store.lastSavedAt
                  ? `Saved at ${new Date(store.lastSavedAt).toLocaleTimeString()}`
                  : ""}
            </p>
            {guardrailError ? (
              <p className="text-sm text-[hsl(var(--destructive))]">{guardrailError}</p>
            ) : null}
          </div>
          <div
            title={
              stripStatus === "BLOCKED"
                ? "Resolve blocker items or record an override before viewing summary"
                : undefined
            }
          >
            <Button
              variant="primary"
              onClick={() => void handleProceedToSummary()}
              className="min-h-[2.75rem]"
            >
              View Summary
            </Button>
          </div>
        </div>
      </div>
    </ErrorBoundary>
  );
}
