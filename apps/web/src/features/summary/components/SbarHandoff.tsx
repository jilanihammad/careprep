"use client";

import { useState, useCallback } from "react";
import { Copy, Check, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SbarHandoffProps } from "../types/summary.types";

const SBAR_COLORS = {
  Situation: { bg: "bg-blue-50 dark:bg-blue-900/10", border: "border-l-blue-500", label: "text-blue-600 dark:text-blue-400" },
  Background: { bg: "bg-amber-50 dark:bg-amber-900/10", border: "border-l-amber-500", label: "text-amber-600 dark:text-amber-400" },
  Assessment: { bg: "bg-emerald-50 dark:bg-emerald-900/10", border: "border-l-emerald-500", label: "text-emerald-600 dark:text-emerald-400" },
  Recommendation: { bg: "bg-violet-50 dark:bg-violet-900/10", border: "border-l-violet-500", label: "text-violet-600 dark:text-violet-400" },
} as const;

interface SbarBlockProps {
  label: keyof typeof SBAR_COLORS;
  content: string;
}

function SbarBlock({ label, content }: SbarBlockProps) {
  const colors = SBAR_COLORS[label];
  return (
    <div className={`rounded-xl border-l-4 ${colors.border} ${colors.bg} p-5`}>
      <p className={`mb-2 text-xs font-bold uppercase tracking-[0.15em] ${colors.label}`}>
        {label}
      </p>
      <p className="text-[1.1875rem] leading-relaxed text-[hsl(var(--foreground))]">{content}</p>
    </div>
  );
}

export function SbarHandoff({
  situation,
  background,
  assessment,
  recommendation,
}: SbarHandoffProps) {
  const [copied, setCopied] = useState(false);

  const [copyError, setCopyError] = useState(false);

  const handleCopyAll = useCallback(() => {
    const text = `SITUATION:\n${situation}\n\nBACKGROUND:\n${background}\n\nASSESSMENT:\n${assessment}\n\nRECOMMENDATION:\n${recommendation}`;
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true);
        setCopyError(false);
        setTimeout(() => setCopied(false), 2000);
      },
      () => {
        setCopyError(true);
        setTimeout(() => setCopyError(false), 3000);
      },
    );
  }, [situation, background, assessment, recommendation]);

  return (
    <div className="mx-auto max-w-2xl space-y-5 overflow-y-auto">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[hsl(var(--foreground))]">
            SBAR Verbal Handoff
          </h1>
          <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            Read each section to the on-call physician
          </p>
        </div>
        <div className="flex shrink-0 gap-2 no-print">
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="gap-1.5"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopyAll}
            className="gap-1.5"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Copied!
              </>
            ) : copyError ? (
              <span className="text-red-600 dark:text-red-400">Copy failed</span>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy All
              </>
            )}
          </Button>
        </div>
      </div>
      <SbarBlock label="Situation" content={situation} />
      <SbarBlock label="Background" content={background} />
      <SbarBlock label="Assessment" content={assessment} />
      <SbarBlock label="Recommendation" content={recommendation} />
    </div>
  );
}
