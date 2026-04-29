"use client";

import { useEffect, useCallback, useState, startTransition } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ErrorBoundary } from "@/components/error-boundary";
import { Alert } from "@/components/ui/alert";
import { AiTrustNotice } from "@/components/ai-trust-notice";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { useAutosave } from "@/hooks/use-autosave";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { useAuth } from "@/providers/auth-provider";
import { getChecklistTrustState } from "@/lib/ai-trust";
import { ChecklistHeader } from "../components/ChecklistHeader";
import { ComplaintSelector } from "../components/ComplaintSelector";
import { ChecklistSection } from "../components/ChecklistSection";
import { EmergencyBanner } from "../components/EmergencyBanner";
import { ReadinessStrip } from "../components/ReadinessStrip";
import { DictatedNoteCapture } from "../components/DictatedNoteCapture";
import { useSelectComplaint } from "../hooks/useSelectComplaint";
import { useSession } from "../hooks/useSession";
import { useExtractResponses, useSaveResponses } from "../hooks/useChecklist";
import { useGuardrails } from "../hooks/useGuardrails";
import { useReadiness } from "../hooks/useReadiness";
import { cancelDebouncedSave, useChecklistStore } from "../stores/checklist.store";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import type { ReadinessState } from "@careprep/shared";
import type { ChecklistExtractionSuggestion } from "@careprep/shared";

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
  const extractResponses = useExtractResponses();
  const selectComplaint = useSelectComplaint();
  const store = useChecklistStore();
  const localReadiness = useReadiness(store.sections, store.responses);
  const [guardrailError, setGuardrailError] = useState<string | null>(null);
  const [extractionApplyError, setExtractionApplyError] = useState<string | null>(null);
  const [extractionChecklistGeneratedAt, setExtractionChecklistGeneratedAt] = useState<string | null>(null);
  const [complaintModalOpen, setComplaintModalOpen] = useState(false);
  const [pendingComplaintText, setPendingComplaintText] = useState("");
  const [pendingComplaintCategoryId, setPendingComplaintCategoryId] = useState<string | null>(null);

  // Initialize store when session data loads
  useEffect(() => {
    if (!session?.checklist) return;

    const storeQuestionIds = store.sections.flatMap((section) =>
      section.questions.map((question) => question.id),
    );
    const sessionQuestionIds = session.checklist.sections.flatMap((section) =>
      section.questions.map((question) => question.id),
    );
    const checklistChanged =
      session.id !== store.sessionId ||
      storeQuestionIds.length !== sessionQuestionIds.length ||
      storeQuestionIds.some((questionId, index) => questionId !== sessionQuestionIds[index]);

    if (checklistChanged) {
      store.init(session.id, session.checklist.sections, session.responses?.answers ?? {});
    }
  }, [session, store]);

  useEffect(() => {
    if (!session) return;
    setPendingComplaintText(session.chiefComplaintText);
    setPendingComplaintCategoryId(session.complaintCategoryId);
  }, [session]);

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

  const handleApplySuggestions = useCallback(
    (suggestions: ChecklistExtractionSuggestion[]) => {
      if (
        extractionChecklistGeneratedAt &&
        extractionChecklistGeneratedAt !== session?.checklist?.generatedAt
      ) {
        setExtractionApplyError("Checklist changed after these suggestions were created. Re-run extraction before applying.");
        return;
      }
      const validQuestionIds = new Set(
        store.sections.flatMap((section) => section.questions.map((question) => question.id)),
      );
      for (const suggestion of suggestions) {
        if (!validQuestionIds.has(suggestion.questionId)) continue;
        store.setResponse(suggestion.questionId, suggestion.proposedValue);
      }
      setExtractionApplyError(null);
    },
    [extractionChecklistGeneratedAt, session?.checklist?.generatedAt, store],
  );

  const handleAcknowledgeEmergency = useCallback(() => {
    store.acknowledgeEmergency(user?.sub ?? "unknown", user?.role ?? "nurse");
  }, [store, user]);

  const handleChangeComplaint = useCallback(async () => {
    if (!pendingComplaintCategoryId) return;

    try {
      cancelDebouncedSave();
      await selectComplaint.mutateAsync({
        sessionId,
        complaintCategoryId: pendingComplaintCategoryId,
        chiefComplaintText: pendingComplaintText.trim() || "General assessment",
      });
      store.reset();
      setComplaintModalOpen(false);
      setGuardrailError(null);
    } catch {
      setGuardrailError("Could not update the complaint. Please try again.");
    }
  }, [pendingComplaintCategoryId, pendingComplaintText, selectComplaint, sessionId, store]);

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
          onEditComplaint={
            session.status === "IN_PROGRESS" ? () => setComplaintModalOpen(true) : undefined
          }
          isUpdatingComplaint={selectComplaint.isPending}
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

        <DictatedNoteCapture
          isExtracting={extractResponses.isPending}
          suggestions={extractResponses.data?.suggestions ?? []}
          errorMessage={
            extractionApplyError ??
            (extractResponses.isError
              ? extractResponses.error?.message ?? "AI suggestions are unavailable."
              : null)
          }
          onExtract={(transcript) =>
            {
              const checklistGeneratedAt = session?.checklist?.generatedAt ?? null;
              setExtractionApplyError(null);
              setExtractionChecklistGeneratedAt(checklistGeneratedAt);
              extractResponses.mutate({
                sessionId,
                transcript,
                checklistGeneratedAt: checklistGeneratedAt ?? undefined,
              });
            }
          }
          onApply={handleApplySuggestions}
        />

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

      <Modal open={complaintModalOpen} onOpenChange={setComplaintModalOpen}>
        <ModalContent className="max-h-[80vh] overflow-y-auto">
          <ModalHeader>
            <ModalTitle>Change Complaint</ModalTitle>
            <ModalDescription>
              Updating the complaint regenerates the checklist for this session and clears the
              current answers so the assessment stays clinically coherent.
            </ModalDescription>
          </ModalHeader>

          <div className="space-y-4 px-6 pb-2">
            {selectComplaint.isError ? (
              <Alert variant="error" onDismiss={() => selectComplaint.reset()}>
                {selectComplaint.error?.message ?? "Failed to update the complaint."}
              </Alert>
            ) : null}

            <ComplaintSelector
              selected={pendingComplaintCategoryId}
              onSelect={(category) => setPendingComplaintCategoryId(category.id)}
            />

            <Input
              label="Chief Complaint"
              value={pendingComplaintText}
              onChange={(event) => setPendingComplaintText(event.target.value)}
              placeholder="Describe the current concern..."
            />
          </div>

          <ModalFooter>
            <ModalClose asChild>
              <Button variant="outline" disabled={selectComplaint.isPending}>
                Cancel
              </Button>
            </ModalClose>
            <Button
              onClick={() => void handleChangeComplaint()}
              disabled={
                selectComplaint.isPending ||
                !pendingComplaintCategoryId ||
                !pendingComplaintText.trim()
              }
            >
              {selectComplaint.isPending ? "Updating..." : "Regenerate checklist"}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </ErrorBoundary>
  );
}
