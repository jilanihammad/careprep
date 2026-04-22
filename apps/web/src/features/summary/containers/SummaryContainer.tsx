"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ErrorBoundary } from "@/components/error-boundary";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { ApiClientError } from "@/lib/api-client";
import { useAutosave } from "@/hooks/use-autosave";
import { SummaryView } from "../components/SummaryView";
import { useGenerateSummary, useSummary, useUpdateNurseRecommendation } from "../hooks/useSummary";

interface SummaryContainerProps {
  sessionId: string;
}

export function SummaryContainer({ sessionId }: SummaryContainerProps) {
  const { data: summary, isLoading, error } = useSummary(sessionId);
  const generateSummary = useGenerateSummary();
  const updateRecommendation = useUpdateNurseRecommendation();
  const [recommendation, setRecommendation] = useState("");
  const [generationError, setGenerationError] = useState<string | null>(null);
  const generationRequestedRef = useRef(false);

  useEffect(() => {
    if (!summary) return;
    setRecommendation(summary.clinicianAuthored.recommendation ?? "");
  }, [summary]);

  useEffect(() => {
    if (!summary || summary.state !== "NO_ARTIFACT") {
      return;
    }
    if (generationRequestedRef.current || generateSummary.isPending) {
      return;
    }
    generationRequestedRef.current = true;
    generateSummary.mutate({
      sessionId,
      nurseRecommendation: resolveGenerationRecommendation(
        recommendation,
        summary.clinicianAuthored.recommendation,
      ),
    });
  }, [generateSummary, recommendation, sessionId, summary]);

  useEffect(() => {
    if (summary?.state === "READY") {
      generationRequestedRef.current = false;
    }
  }, [summary?.state]);

  useEffect(() => {
    if (!generateSummary.isError) return;
    setGenerationError("Generation failed. Review the guardrails below or retry the synthesis.");
  }, [generateSummary.isError]);

  const handleSave = useCallback(async () => {
    if (!sessionId) return;
    await updateRecommendation.mutateAsync({
      sessionId,
      nurseRecommendation: recommendation,
    });
  }, [recommendation, sessionId, updateRecommendation]);

  useAutosave(recommendation, handleSave, 2000);

  if (isLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  const persistedRecommendation = summary?.clinicianAuthored.recommendation ?? null;

  return (
    <ErrorBoundary>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/sessions/${sessionId}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[hsl(var(--muted-foreground))] transition-colors hover:text-[hsl(var(--foreground))]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Checklist
          </Link>

          {generationError ? (
            <Button
              variant="outline"
              onClick={() => {
                generationRequestedRef.current = false;
                setGenerationError(null);
                generateSummary.reset();
                generateSummary.mutate({
                  sessionId,
                  nurseRecommendation: resolveGenerationRecommendation(
                    recommendation,
                    persistedRecommendation,
                  ),
                });
              }}
            >
              Retry synthesis
            </Button>
          ) : null}
        </div>

        {error ? (
          <SummaryErrorState
            sessionId={sessionId}
            message={resolveSummaryErrorMessage(error)}
          />
        ) : !summary ? (
          <SummaryErrorState
            sessionId={sessionId}
            message="CarePrep did not receive a summary payload for this session."
          />
        ) : null}

        {generationError ? (
          <section className="rounded-[1.35rem] border border-[hsl(var(--warning)/0.24)] bg-[hsl(var(--warning)/0.12)] px-4 py-3 text-sm text-[hsl(var(--foreground))]">
            {generationError}
          </section>
        ) : null}

        {!error && summary ? (
          <SummaryView
            summary={summary}
            recommendation={recommendation}
            onRecommendationChange={setRecommendation}
            isSavingRecommendation={updateRecommendation.isPending}
            isGenerating={generateSummary.isPending}
            onGenerate={() => {
              generationRequestedRef.current = true;
              setGenerationError(null);
              generateSummary.mutate({
                sessionId,
                nurseRecommendation: resolveGenerationRecommendation(
                  recommendation,
                  persistedRecommendation,
                ),
              });
            }}
          />
        ) : null}
      </div>
    </ErrorBoundary>
  );
}

function SummaryErrorState({ sessionId, message }: { sessionId: string; message: string }) {
  return (
    <section className="hero-panel rounded-[1.8rem] p-6 text-center">
      <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
        Summary unavailable
      </p>
      <h2 className="mt-4 font-heading text-3xl font-semibold text-[hsl(var(--foreground))]">
        This summary could not be opened right now.
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-[hsl(var(--muted-foreground))]">
        {message}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button asChild variant="outline">
          <Link href="/summaries">Back to summaries</Link>
        </Button>
        <Button asChild>
          <Link href={`/sessions/${sessionId}`}>Open checklist</Link>
        </Button>
      </div>
    </section>
  );
}

function resolveSummaryErrorMessage(error: unknown) {
  if (error instanceof ApiClientError) {
    if (error.status === 401) {
      return "Your session expired. Sign in again, then reopen the summary from the archive.";
    }
    if (error.status === 404) {
      return "This summary no longer exists in the active workspace. Refresh the archive before retrying.";
    }
    if (error.status >= 500) {
      return "The backend returned an error while loading this summary. Retry after the local API finishes recovering.";
    }
  }

  return "CarePrep could not load the summary details for this session.";
}

function resolveGenerationRecommendation(localValue: string, persistedValue: string | null) {
  const trimmedLocal = localValue.trim();
  if (trimmedLocal) {
    return trimmedLocal;
  }
  return persistedValue ?? localValue;
}
