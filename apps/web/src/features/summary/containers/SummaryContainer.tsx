"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ErrorBoundary } from "@/components/error-boundary";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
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

  if (error) {
    throw error;
  }

  if (!summary) {
    throw new Error("Summary response missing.");
  }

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
                    summary.clinicianAuthored.recommendation,
                  ),
                });
              }}
            >
              Retry synthesis
            </Button>
          ) : null}
        </div>

        {generationError ? (
          <section className="rounded-[1.35rem] border border-[hsl(var(--warning)/0.24)] bg-[hsl(var(--warning)/0.12)] px-4 py-3 text-sm text-[hsl(var(--foreground))]">
            {generationError}
          </section>
        ) : null}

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
                summary.clinicianAuthored.recommendation,
              ),
            });
          }}
        />
      </div>
    </ErrorBoundary>
  );
}

function resolveGenerationRecommendation(localValue: string, persistedValue: string | null) {
  const trimmedLocal = localValue.trim();
  if (trimmedLocal) {
    return trimmedLocal;
  }
  return persistedValue ?? localValue;
}
