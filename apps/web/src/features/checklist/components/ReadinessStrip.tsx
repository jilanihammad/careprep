import { CheckCircle2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReadinessStripProps } from "../types/checklist.types";

export function ReadinessStrip({ ready, score, maxScore, missingRequired }: ReadinessStripProps) {
  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;

  return (
    <div
      role="status"
      aria-label={ready ? "Patient ready" : "Patient not ready"}
      className={cn(
        "rounded-[1.7rem] border p-5 shadow-card",
        ready
          ? "border-[hsl(var(--success)/0.24)] bg-[hsl(var(--success)/0.12)]"
          : "border-[hsl(var(--warning)/0.24)] bg-[hsl(var(--warning)/0.12)]",
      )}
    >
      <div className="flex flex-col gap-4 tablet:flex-row tablet:items-center">
        {ready ? (
          <CheckCircle2 className="h-7 w-7 shrink-0 text-[hsl(var(--success))]" />
        ) : (
          <XCircle className="h-7 w-7 shrink-0 text-[hsl(var(--warning))]" />
        )}
        <div className="flex-1">
          <p
            className={cn(
              "font-heading text-lg font-semibold",
              ready ? "text-[hsl(var(--success))]" : "text-[hsl(var(--warning))]",
            )}
          >
            {ready ? "Ready for handoff" : "Not ready"}
          </p>
          <p
            className={cn(
              "text-sm",
              ready ? "text-[hsl(var(--success))]" : "text-[hsl(var(--warning))]",
            )}
          >
            {percentage}% complete ({score}/{maxScore})
          </p>
        </div>

        <div className="tablet:w-40">
          <div
            className={cn(
              "h-2.5 overflow-hidden rounded-full",
              ready ? "bg-[hsl(var(--success)/0.2)]" : "bg-[hsl(var(--warning)/0.2)]",
            )}
          >
            <div
              className={cn(
                "h-full rounded-full transition-all",
                ready ? "bg-[hsl(var(--success))]" : "bg-[hsl(var(--warning))]",
              )}
              style={{ width: `${percentage}%` }}
            />
          </div>
        </div>
      </div>

      {!ready && missingRequired.length > 0 && (
        <div className="mt-3 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[hsl(var(--warning))]">
            Missing required fields:
          </p>
          <ul className="list-inside list-disc text-xs text-[hsl(var(--warning))]">
            {missingRequired.map((field) => (
              <li key={field}>{field}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
