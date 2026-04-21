"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ErrorBoundary } from "@/components/error-boundary";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { useAutosave } from "@/hooks/use-autosave";
import { SummaryView } from "../components/SummaryView";
import { SbarHandoff } from "../components/SbarHandoff";
import { NurseRecommendation } from "../components/NurseRecommendation";
import { useSummary, useUpdateNurseRecommendation } from "../hooks/useSummary";

interface SummaryContainerProps {
  sessionId: string;
}

export function SummaryContainer({ sessionId }: SummaryContainerProps) {
  const { data: summary, isLoading, error } = useSummary(sessionId);
  const updateRecommendation = useUpdateNurseRecommendation();
  const [nurseRec, setNurseRec] = useState("");
  const [showHandoff, setShowHandoff] = useState(false);

  useEffect(() => {
    if (summary) {
      setNurseRec(summary.nurseRecommendation ?? "");
    }
  }, [summary]);

  const handleSave = useCallback(async () => {
    if (!sessionId) return;
    await updateRecommendation.mutateAsync({ sessionId, nurseRecommendation: nurseRec });
  }, [sessionId, nurseRec, updateRecommendation]);

  useAutosave(nurseRec, handleSave, 2000);

  if (error) throw error;

  if (isLoading || !summary) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Spinner size="lg" />
      </div>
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
