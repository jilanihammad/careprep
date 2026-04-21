import { AlertTriangle, CheckCircle2, ShieldAlert, Siren } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReadinessStripProps } from "../types/checklist.types";

export function ReadinessStrip({
  status,
  score,
  maxScore,
  blockers,
  warnings,
  overrideReason,
}: ReadinessStripProps) {
  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  const tone =
    status === "READY"
      ? "success"
      : status === "OVERRIDE"
        ? "warning"
        : status === "READY_WITH_WARNINGS"
          ? "warning"
          : "danger";
  const copy =
    status === "READY"
      ? "Ready for summary"
      : status === "OVERRIDE"
        ? "Proceeding via override"
        : status === "READY_WITH_WARNINGS"
          ? "Ready with cautions"
          : "Summary blocked";
  const icon =
    status === "READY" ? (
      <CheckCircle2 className="h-7 w-7 shrink-0 text-[hsl(var(--success))]" />
    ) : status === "OVERRIDE" ? (
      <ShieldAlert className="h-7 w-7 shrink-0 text-[hsl(var(--warning))]" />
    ) : status === "READY_WITH_WARNINGS" ? (
      <AlertTriangle className="h-7 w-7 shrink-0 text-[hsl(var(--warning))]" />
    ) : (
      <Siren className="h-7 w-7 shrink-0 text-[hsl(var(--destructive))]" />
    );

  return (
    <div
      role="status"
      aria-label={`Guardrail status ${status.toLowerCase().replaceAll("_", " ")}`}
      className={cn(
        "rounded-[1.7rem] border p-5 shadow-card",
        tone === "success"
          ? "border-[hsl(var(--success)/0.24)] bg-[hsl(var(--success)/0.12)]"
          : tone === "danger"
            ? "border-[hsl(var(--destructive)/0.24)] bg-[hsl(var(--destructive)/0.08)]"
            : "border-[hsl(var(--warning)/0.24)] bg-[hsl(var(--warning)/0.12)]",
      )}
    >
      <div className="flex flex-col gap-4 tablet:flex-row tablet:items-center">
        {icon}
        <div className="flex-1">
          <p
            className={cn(
              "font-heading text-lg font-semibold",
              tone === "success"
                ? "text-[hsl(var(--success))]"
                : tone === "danger"
                  ? "text-[hsl(var(--destructive))]"
                  : "text-[hsl(var(--warning))]",
            )}
          >
            {copy}
          </p>
          <p
            className={cn(
              "text-sm",
              tone === "success"
                ? "text-[hsl(var(--success))]"
                : tone === "danger"
                  ? "text-[hsl(var(--destructive))]"
                  : "text-[hsl(var(--warning))]",
            )}
          >
            {percentage}% complete ({score}/{maxScore})
          </p>
          {overrideReason ? (
            <p className="mt-1 text-xs font-medium text-[hsl(var(--warning))]">
              Override reason: {overrideReason}
            </p>
          ) : null}
        </div>

        <div className="tablet:w-40">
          <div
            className={cn(
              "h-2.5 overflow-hidden rounded-full",
              tone === "success"
                ? "bg-[hsl(var(--success)/0.2)]"
                : tone === "danger"
                  ? "bg-[hsl(var(--destructive)/0.18)]"
                  : "bg-[hsl(var(--warning)/0.2)]",
            )}
          >
            <div
              className={cn(
                "h-full rounded-full transition-all",
                tone === "success"
                  ? "bg-[hsl(var(--success))]"
                  : tone === "danger"
                    ? "bg-[hsl(var(--destructive))]"
                    : "bg-[hsl(var(--warning))]",
              )}
              style={{ width: `${percentage}%` }}
            />
          </div>
        </div>
      </div>

      {blockers.length > 0 && (
        <div className="mt-3 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[hsl(var(--destructive))]">
            Blockers
          </p>
          <ul className="list-inside list-disc text-xs text-[hsl(var(--destructive))]">
            {blockers.map((field) => (
              <li key={field}>{field}</li>
            ))}
          </ul>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="mt-3 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[hsl(var(--warning))]">
            Cautions
          </p>
          <ul className="list-inside list-disc text-xs text-[hsl(var(--warning))]">
            {warnings.map((field) => (
              <li key={field}>{field}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
