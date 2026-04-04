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
        "rounded-lg border p-4",
        ready
          ? "border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-950/50"
          : "border-yellow-200 bg-yellow-50 dark:border-yellow-800 dark:bg-yellow-950/50",
      )}
    >
      <div className="flex items-center gap-3">
        {ready ? (
          <CheckCircle2 className="h-6 w-6 shrink-0 text-green-600 dark:text-green-400" />
        ) : (
          <XCircle className="h-6 w-6 shrink-0 text-yellow-600 dark:text-yellow-400" />
        )}
        <div className="flex-1">
          <p
            className={cn(
              "text-sm font-semibold",
              ready ? "text-green-800 dark:text-green-200" : "text-yellow-800 dark:text-yellow-200",
            )}
          >
            {ready ? "Ready for handoff" : "Not ready"}
          </p>
          <p
            className={cn(
              "text-sm",
              ready ? "text-green-700 dark:text-green-300" : "text-yellow-700 dark:text-yellow-300",
            )}
          >
            {percentage}% complete ({score}/{maxScore})
          </p>
        </div>
      </div>

      {!ready && missingRequired.length > 0 && (
        <div className="mt-3 space-y-1">
          <p className="text-xs font-medium text-yellow-800 dark:text-yellow-200">
            Missing required fields:
          </p>
          <ul className="list-inside list-disc text-xs text-yellow-700 dark:text-yellow-300">
            {missingRequired.map((field) => (
              <li key={field}>{field}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
