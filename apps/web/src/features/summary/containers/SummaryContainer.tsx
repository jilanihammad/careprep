"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, ShieldAlert } from "lucide-react";
import { ErrorBoundary } from "@/components/error-boundary";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { useAutosave } from "@/hooks/use-autosave";
import { SummaryView } from "../components/SummaryView";
import { SbarHandoff } from "../components/SbarHandoff";
import { NurseRecommendation } from "../components/NurseRecommendation";
import { useGenerateSummary, useSummary, useUpdateNurseRecommendation } from "../hooks/useSummary";
import { useGuardrails } from "../../checklist/hooks/useGuardrails";
import { ApiClientError } from "@/lib/api-client";

interface SummaryContainerProps {
  sessionId: string;
}

export function SummaryContainer({ sessionId }: SummaryContainerProps) {
  const { data: summary, isLoading, error } = useSummary(sessionId);
  const {
    data: guardrails,
    isLoading: guardrailsLoading,
    error: guardrailsError,
  } = useGuardrails(sessionId);
  const generateSummary = useGenerateSummary();
  const updateRecommendation = useUpdateNurseRecommendation();
  const [nurseRec, setNurseRec] = useState("");
  const [showHandoff, setShowHandoff] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const generationRequestedRef = useRef(false);

  useEffect(() => {
    if (summary) {
      setNurseRec(summary.nurseRecommendation ?? "");
    }
  }, [summary]);

  const hasSummaryArtifact =
    summary != null &&
    typeof summary === "object" &&
    "sbar" in summary &&
    summary.sbar != null &&
    typeof summary.sbar === "object";

  useEffect(() => {
    if (!guardrails || guardrails.status === "BLOCKED" || hasSummaryArtifact) {
      return;
    }
    if (generationRequestedRef.current || generateSummary.isPending) {
      return;
    }
    setGenerationError(null);
    generationRequestedRef.current = true;
    generateSummary.mutate({ sessionId, nurseRecommendation: nurseRec });
  }, [
    generateSummary,
    guardrails,
    hasSummaryArtifact,
    nurseRec,
    sessionId,
  ]);

  useEffect(() => {
    if (hasSummaryArtifact) {
      generationRequestedRef.current = false;
    }
  }, [hasSummaryArtifact]);

  useEffect(() => {
    if (!generateSummary.isError) {
      return;
    }
    setGenerationError("Summary generation failed. Retry from this screen or return to the checklist.");
  }, [generateSummary.isError]);

  const handleSave = useCallback(async () => {
    if (!sessionId) return;
    await updateRecommendation.mutateAsync({ sessionId, nurseRecommendation: nurseRec });
  }, [sessionId, nurseRec, updateRecommendation]);

  useAutosave(nurseRec, handleSave, 2000);

  if (isLoading || guardrailsLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (guardrailsError) {
    throw guardrailsError;
  }

  if (error && !(error instanceof ApiClientError && error.status === 404)) {
    throw error;
  }

  if (guardrails?.status === "BLOCKED") {
    return (
      <ErrorBoundary>
        <div className="space-y-6">
          <Link
            href={`/sessions/${sessionId}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[hsl(var(--muted-foreground))] transition-colors hover:text-[hsl(var(--foreground))]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Checklist
          </Link>

          <section
            aria-label="Summary blocked"
            className="rounded-[1.6rem] border border-[hsl(var(--destructive)/0.24)] bg-[hsl(var(--destructive)/0.08)] p-6"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-1 h-5 w-5 text-[hsl(var(--destructive))]" />
              <div className="space-y-2">
                <p className="font-heading text-xl font-semibold text-[hsl(var(--destructive))]">
                  Summary generation is blocked
                </p>
                <p className="text-sm text-[hsl(var(--foreground))]">
                  Complete the blocker items in the checklist or record an override before
                  generating the summary.
                </p>
                <ul className="list-inside list-disc text-sm text-[hsl(var(--foreground))]">
                  {(guardrails.blockers ?? []).map((blocker) => (
                    <li key={`${blocker.code}-${blocker.questionId ?? blocker.label}`}>
                      {blocker.label}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <NurseRecommendation value={nurseRec} onChange={setNurseRec} />
        </div>
      </ErrorBoundary>
    );
  }

  if (!hasSummaryArtifact) {
    return (
      <ErrorBoundary>
        <div className="space-y-6">
          <Link
            href={`/sessions/${sessionId}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[hsl(var(--muted-foreground))] transition-colors hover:text-[hsl(var(--foreground))]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Checklist
          </Link>
          <section
            aria-label="Summary generation"
            className="rounded-[1.5rem] border border-[hsl(var(--border)/0.84)] bg-[hsl(var(--card)/0.72)] p-6"
          >
            <div className="flex items-center gap-3">
              <Spinner size="md" />
              <div className="space-y-1">
                <p className="font-heading text-lg font-semibold">Preparing summary</p>
                <p className="text-sm text-[hsl(var(--muted-foreground))]">
                  {generateSummary.isError
                    ? "Summary generation failed. Retry from this screen or return to the checklist."
                    : "Generating the latest summary from the saved checklist responses."}
                </p>
              </div>
            </div>
            {generationError ? (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-[1rem] border border-[hsl(var(--warning)/0.24)] bg-[hsl(var(--warning)/0.12)] px-4 py-3">
                <p className="text-sm text-[hsl(var(--foreground))]">{generationError}</p>
                <Button
                  variant="outline"
                  onClick={() => {
                    generationRequestedRef.current = false;
                    setGenerationError(null);
                    generateSummary.reset();
                  }}
                >
                  Retry
                </Button>
              </div>
            ) : null}
          </section>
          <NurseRecommendation value={nurseRec} onChange={setNurseRec} />
        </div>
      </ErrorBoundary>
    );
  }

  if (showHandoff) {
    return (
      <ErrorBoundary>
        <div className="space-y-6">
          <Button
            variant="outline"
            onClick={() => setShowHandoff(false)}
            className="min-h-[2.75rem] gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Summary
          </Button>
          <SbarHandoff
            situation={summary.sbar.situation}
            background={summary.sbar.background}
            assessment={summary.sbar.assessment}
            recommendation={summary.sbar.recommendation}
          />
        </div>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="space-y-6">
        <Link
          href={`/sessions/${sessionId}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[hsl(var(--muted-foreground))] transition-colors hover:text-[hsl(var(--foreground))]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Checklist
        </Link>

        {guardrails?.status === "READY_WITH_WARNINGS" || guardrails?.status === "OVERRIDE" ? (
          <section
            aria-label="Summary guardrails"
            className="rounded-[1.4rem] border border-[hsl(var(--warning)/0.24)] bg-[hsl(var(--warning)/0.12)] p-4"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 text-[hsl(var(--warning))]" />
              <div className="space-y-2">
                <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[hsl(var(--warning))]">
                  {guardrails.status === "OVERRIDE" ? "Override active" : "Caution"}
                </p>
                <ul className="list-inside list-disc text-sm text-[hsl(var(--foreground))]">
                  {(guardrails.warnings ?? []).map((warning) => (
                    <li key={`${warning.code}-${warning.questionId ?? warning.label}`}>
                      {warning.label}
                    </li>
                  ))}
                </ul>
                {guardrails.overrideInfo ? (
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">
                    Override reason: {guardrails.overrideInfo.reason}
                  </p>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}

        <SummaryView
          situation={summary.sbar.situation}
          background={summary.sbar.background}
          assessment={summary.sbar.assessment}
          recommendation={summary.sbar.recommendation}
          nurseRecommendation={nurseRec}
          generatedAt={summary.generatedAt}
          status={summary.status}
        />

        <NurseRecommendation value={nurseRec} onChange={setNurseRec} />

        <div className="flex justify-end">
          <Button
            variant="primary"
            onClick={() => setShowHandoff(true)}
            className="min-h-[2.75rem] gap-2"
          >
            View SBAR Handoff
            <ArrowLeft className="h-4 w-4 rotate-180" />
          </Button>
        </div>
      </div>
    </ErrorBoundary>
  );
}
