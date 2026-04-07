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
        "rounded-xl border p-4",
        ready
          ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30"
          : "border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30",
      )}
    >
      <div className="flex items-center gap-3">
        {ready ? (
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <XCircle className="h-6 w-6 shrink-0 text-amber-600 dark:text-amber-400" />
        )}
        <div className="flex-1">
          <p
            className={cn(
              "font-heading text-sm font-semibold",
              ready
                ? "text-emerald-800 dark:text-emerald-200"
                : "text-amber-800 dark:text-amber-200",
            )}
          >
            {ready ? "Ready for handoff" : "Not ready"}
          </p>
          <p
            className={cn(
              "text-sm",
              ready
                ? "text-emerald-700 dark:text-emerald-300"
                : "text-amber-700 dark:text-amber-300",
            )}
          >
            {percentage}% complete ({score}/{maxScore})
          </p>
        </div>

        {/* Progress bar */}
        <div className="hidden w-24 tablet:block">
          <div
            className={cn(
              "h-2 overflow-hidden rounded-full",
              ready ? "bg-emerald-200 dark:bg-emerald-800" : "bg-amber-200 dark:bg-amber-800",
            )}
          >
            <div
              className={cn(
                "h-full rounded-full transition-all",
                ready ? "bg-emerald-500" : "bg-amber-500",
              )}
              style={{ width: `${percentage}%` }}
            />
          </div>
        </div>
      </div>

      {!ready && missingRequired.length > 0 && (
        <div className="mt-3 space-y-1">
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-200">
            Missing required fields:
          </p>
          <ul className="list-inside list-disc text-xs text-amber-700 dark:text-amber-300">
            {missingRequired.map((field) => (
              <li key={field}>{field}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
