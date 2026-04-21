"use client";

import { useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { ErrorBoundary } from "@/components/error-boundary";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { useAutosave } from "@/hooks/use-autosave";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { useAuth } from "@/providers/auth-provider";
import { ChecklistHeader } from "../components/ChecklistHeader";
import { ChecklistSection } from "../components/ChecklistSection";
import { EmergencyBanner } from "../components/EmergencyBanner";
import { ReadinessStrip } from "../components/ReadinessStrip";
import { useSession } from "../hooks/useSession";
import { useSaveResponses } from "../hooks/useChecklist";
import { useReadiness } from "../hooks/useReadiness";
import { useChecklistStore } from "../stores/checklist.store";

interface ChecklistContainerProps {
  sessionId: string;
}

export function ChecklistContainer({ sessionId }: ChecklistContainerProps) {
  const router = useRouter();
  const { user, onBeforeLogout } = useAuth();
  const { data: session, isLoading, error } = useSession(sessionId);
  const saveResponses = useSaveResponses();
  const store = useChecklistStore();
  const readiness = useReadiness(store.sections, store.responses);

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
          ready={readiness.ready}
          score={readiness.score}
          maxScore={readiness.maxScore}
          missingRequired={readiness.missingRequired}
        />

        <div className="space-y-4">
          {store.sections.map((section) => (
            <ChecklistSection
              key={section.id}
              id={section.id}
              title={section.title}
              questions={section.questions.map((q) => ({
                id: q.id,
                text: q.text,
                type: q.type as "text" | "number" | "boolean" | "select" | "multi-select",
                required: q.required,
                options: q.options,
                ehrValue: q.ehrValue,
                value: store.responses[q.id]?.value ?? q.answer ?? "",
                onChange: handleResponseChange,
              }))}
            />
          ))}
        </div>

        <div className="flex items-center justify-between rounded-[1.5rem] border border-[hsl(var(--border)/0.84)] bg-[hsl(var(--card)/0.72)] px-5 py-4 shadow-card">
          <p className="text-xs uppercase tracking-[0.18em] text-[hsl(var(--muted-foreground))]">
            {store.dirty
              ? "Unsaved changes..."
              : store.lastSavedAt
                ? `Saved at ${new Date(store.lastSavedAt).toLocaleTimeString()}`
                : ""}
          </p>
          <div title={readiness.ready ? undefined : "Complete all required fields to view summary"}>
            <Button
              variant="primary"
              onClick={() => router.push(`/sessions/${sessionId}/summary`)}
              disabled={!readiness.ready}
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
